from datetime import datetime, timedelta, timezone
import logging
from typing import Optional
import uuid
from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, object_session
from config.settings import Settings
from models.category import Category
from models.department import Department
from services.department_ids import DEPARTMENTS
from services.assignment import automatic
from models.complaint import Complaint
from models.user import User
from repositories import (
    auth_repository,
    complaint_repository,
    pending_submission_repository,
)
from schemas.auth import OtpDispatchResponse
from schemas.complaint import (
    ComplaintSubmissionRequest,
    ComplaintSubmissionResponse,
    ComplaintSummaryOut,
    GuestComplaintInitiateRequest,
    GuestComplaintInitiateResponse,
    GuestComplaintResendRequest,
    GuestComplaintVerifyRequest,
    OfficerComplaintOut,
    OfficerComplaintUpdateRequest,
    PublicTrackComplaintRequest,
    PublicTrackComplaintResponse,
)
from schemas.complaint import ClassificationNotice, TextClassification, TextClassificationRequest
from schemas.voice import VoiceExtractRequest
from services import auth_service, grievance_ai_adapter, grievance_guard as guard

logger = logging.getLogger(__name__)

PUBLIC_STATUS_SUMMARIES: dict[str, str] = {
    "submitted": "Complaint has been received and logged for departmental review.",
    "under_review": "Complaint is currently under review by the portal desk.",
    "assigned": "Complaint has been assigned to the concerned department.",
    "in_progress": "Work is currently in progress by the assigned department.",
    "awaiting_citizen": "Department has requested additional citizen confirmation.",
    "resolved": "Department has recorded an official resolution.",
    "closed": "Complaint has been closed after resolution.",
    "rejected": "Complaint was closed without action after review.",
}


def _generate_complaint_id() -> str:
    year = datetime.now(timezone.utc).year
    token = uuid.uuid4().hex[:8].upper()
    return f"CR-{year}-{token}"


def to_complaint_summary_out(complaint: Complaint) -> ComplaintSummaryOut:
    return ComplaintSummaryOut(
        complaintId=complaint.complaint_id,
        categoryId=complaint.category_id,
        userId=str(complaint.user_id),
        title=complaint.title,
        description=complaint.description,
        category=complaint.category,
        subcategory=complaint.subcategory,
        departmentId=complaint.department_id,
        assignedEmployee=complaint.assigned_officer.account.employee_id if complaint.assigned_officer else None,
        locationAddress=complaint.location_address,
        locationCity=complaint.location_city,
        locationArea=complaint.location_area,
        locationWard=complaint.location_ward,
        duration=complaint.duration,
        affectedCount=complaint.affected_count,
        inputLanguage=complaint.input_language,  # type: ignore[arg-type]
        inputMethod=complaint.input_method,  # type: ignore[arg-type]
        status=complaint.status,  # type: ignore[arg-type]
        officerNotes=complaint.officer_notes,
        createdAt=complaint.created_at.isoformat(),
        updatedAt=complaint.updated_at.isoformat(),
    )


def staff_summary(complaint: Complaint) -> ComplaintSummaryOut:
    result = to_complaint_summary_out(complaint)
    session = object_session(complaint)
    category = session.get(Category, complaint.category_id) if session and complaint.category_id else None
    if category and (category.sensitive or category.identity_hiding):
        result.userId = ""
        citizen = complaint.user
        for key in ("title", "description", "locationAddress", "duration", "officerNotes",
                    "locationCity", "locationArea", "locationWard"):
            value = getattr(result, key)
            if value:
                setattr(result, key, guard.redact(value, citizen))
    return result


def to_officer_complaint_out(complaint: Complaint) -> OfficerComplaintOut:
    base = staff_summary(complaint)
    citizen_name = complaint.user.full_name if base.userId and complaint.user else "—"
    return OfficerComplaintOut(**base.model_dump(), citizenName=citizen_name,
                               needsIntervention=bool(complaint.needs_intervention),
                               transferRequested=complaint.transfer_requested,
                               evidenceIds=[item.id for item in complaint.evidence])


def _to_submission_response(
    complaint: Complaint, acknowledgement: str
) -> ComplaintSubmissionResponse:
    return ComplaintSubmissionResponse(
        success=True,
        complaintId=complaint.complaint_id,
        status="assigned" if complaint.status == "assigned" else "submitted",
        submittedAt=complaint.created_at.isoformat(),
        acknowledgement=acknowledgement,
        categoryId=complaint.category_id,
        departmentId=complaint.department_id,
    )


async def classify_text(db: Session, payload: TextClassificationRequest,
                        settings: Settings) -> TextClassification | ClassificationNotice | None:
    # Suppress identity extraction even for guests. Only routing fields are returned.
    try:
        result = await grievance_ai_adapter.extract_text_grievance(
            VoiceExtractRequest(transcript=payload.description, spokenLanguage=payload.inputLanguage),
            authenticated=True, settings=settings)
    except HTTPException as exc:
        if exc.status_code in (502, 503, 504):
            return ClassificationNotice(securityNotice="filtered") if guard.scan(payload.description)[1] else None
        raise
    if result.securityNotice == "review":
        return ClassificationNotice(securityNotice="review", coordinationToken=result.coordinationToken)
    g = result.grievance
    if not g or not isinstance(g.category_id, str) or not result.complaintFields.preferredDepartmentId:
        return ClassificationNotice(securityNotice="review", coordinationToken="review") if result.coordinationToken else None
    row = db.get(Category, g.category_id)
    if (not row or row.responsible_department_id != g.responsible_department_id
            or row.category.casefold() != (g.category or "").strip().casefold()
            or row.subcategory.casefold() != (g.complaint_subcategory or "").strip().casefold()):
        return None
    department = db.get(Department, row.responsible_department_id)
    slug = result.complaintFields.preferredDepartmentId
    if (not department or department.department_name != row.responsible_department
            or DEPARTMENTS.get(row.responsible_department_id) != (department.department_name, slug)):
        return None
    return TextClassification(coordinationToken=result.coordinationToken, securityNotice=result.securityNotice, reviewDescription=result.reviewDescription,
                              categoryId=row.category_id, category=row.category,
                              subcategory=row.subcategory, preferredDepartmentId=slug,
                              officialDepartmentId=row.responsible_department_id)


def _validate_category(db: Session, payload: ComplaintSubmissionRequest) -> None:
    # A partial classification cannot identify a master row. Preserve a standalone
    # department choice only when it was not part of a discarded classification.
    if not payload.category or not payload.subcategory:
        if payload.categoryId:
            payload.preferredDepartmentId = None
        payload.categoryId = None
        return

    if payload.categoryId:
        row = db.get(Category, payload.categoryId)
        if (row is None or row.category.casefold() != payload.category.casefold()
                or row.subcategory.casefold() != payload.subcategory.casefold()):
            raise HTTPException(422, "Unknown category ID or inconsistent classification.")
    else:
        # Manual corrections discard the old ID. Never guess on ambiguous labels.
        matches = db.query(Category).filter(
            func.lower(Category.category) == payload.category.lower(),
            func.lower(Category.subcategory) == payload.subcategory.lower(),
        ).limit(2).all()
        if len(matches) != 1:
            return
        row = matches[0]

    department = db.get(Department, row.responsible_department_id)
    mapping = DEPARTMENTS.get(row.responsible_department_id)
    if (not department or not mapping or department.department_name != row.responsible_department
            or mapping[0] != department.department_name):
        raise HTTPException(422, "The category's department could not be verified.")

    # Only initial routing uses the category master. Later transfers stay independent.
    payload.categoryId = row.category_id
    payload.category = row.category
    payload.subcategory = row.subcategory
    payload.preferredDepartmentId = mapping[1]


def persist_complaint_submission(
    db: Session,
    payload: ComplaintSubmissionRequest,
    authenticated_user: User,
) -> ComplaintSubmissionResponse:
    """
    Validate and permanently store a complaint for an authenticated citizen.
    Never creates duplicate user records and never overwrites saved profile data.
    Supports scoped idempotency for retries by the same authenticated user.
    """
    if payload.idempotencyKey:
        existing = complaint_repository.get_complaint_by_user_and_idempotency(
            db, authenticated_user.user_id, payload.idempotencyKey
        )
        if existing is not None:
            return _to_submission_response(
                existing,
                "Complaint was already registered for this submission.",
            )

    reasons = guard.submission(payload)
    _validate_category(db, payload)
    for attempt in range(3):
        complaint_id = _generate_complaint_id()
        try:
            complaint = complaint_repository.create_complaint_for_user(
                db,
                user_id=authenticated_user.user_id,
                payload=payload,
                complaint_id=complaint_id,
                idempotency_key=payload.idempotencyKey,
            )
            automatic(db, complaint, payload.coordinationToken, filtered=bool(reasons))
            guard.audit(payload.inputMethod + "Submit", reasons, "filtered", complaint_id, db)
            db.commit()
            db.refresh(complaint)
            return _to_submission_response(
                complaint,
                "Complaint validated and permanently stored in PostgreSQL.",
            )
        except IntegrityError:
            db.rollback()
            if payload.idempotencyKey:
                existing = complaint_repository.get_complaint_by_user_and_idempotency(
                    db, authenticated_user.user_id, payload.idempotencyKey
                )
                if existing is not None:
                    return _to_submission_response(
                        existing,
                        "Complaint was already registered for this submission.",
                    )
            if attempt == 2:
                logger.error("Failed to generate unique complaint_id after retries.")
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="Unable to assign a unique complaint ID. Please try again.",
                )
        except SQLAlchemyError as exc:
            db.rollback()
            logger.error("Database persistence error (%s).", type(exc).__name__)
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Database storage is currently unavailable. Please try again later.",
            )

    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Database storage is currently unavailable. Please try again later.",
    )


def initiate_guest_complaint_submission(
    db: Session,
    settings: Settings,
    payload: GuestComplaintInitiateRequest,
) -> GuestComplaintInitiateResponse:
    """
    Validate a guest/logged-out complaint draft, hold it in pending_complaint_submissions,
    and dispatch a mobile OTP. Returns a strictly generic response so existing accounts
    are never revealed prior to OTP verification.
    """
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(seconds=settings.pending_submission_expiry_seconds)
    mobile_number = payload.citizenSnapshot.mobileNumber
    reasons = guard.submission(payload)
    _validate_category(db, payload)
    payload_json = payload.model_dump(mode="json")
    if reasons:
        payload_json["_guard"] = sorted(reasons)

    try:
        # A lost initiate response must not issue a second OTP for the same draft.
        from models.auth import OtpVerification
        prior = pending_submission_repository.get_by_mobile_and_idempotency(
            db, mobile_number, payload.idempotencyKey, for_update=True)
        if (prior and prior.otp_id and not prior.completed_complaint_id
                and prior.expires_at > now and prior.payload_json == payload_json):
            code = db.get(OtpVerification, prior.otp_id)
            if (code and not code.consumed_at and code.expires_at > now
                    and code.attempt_count < code.max_attempts):
                return GuestComplaintInitiateResponse(
                    submissionToken=str(prior.submission_token),
                    expiresInSeconds=int((code.expires_at-now).total_seconds()),
                    resendCooldownSeconds=max(0, settings.otp_resend_cooldown_seconds -
                                              int((now-code.last_sent_at).total_seconds())),
                    deliveryMode="sms" if settings.sms_provider == "http_webhook" else "dev_local_file",
                    message="Verification code already sent.")
        pending = pending_submission_repository.create_or_refresh_pending(
            db,
            mobile_number=mobile_number,
            idempotency_key=payload.idempotencyKey,
            payload_json=payload_json,
            expires_at=expires_at,
        )
        dispatch, otp_record = auth_service.issue_guest_complaint_otp(
            db, settings=settings, mobile_number=mobile_number
        )
        pending.otp_id = otp_record.otp_id
        db.commit()
    except HTTPException:
        raise
    except SQLAlchemyError as exc:
        db.rollback()
        logger.error("Failed to store pending guest submission (%s).", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to initiate verification right now. Please try again.",
        )

    return GuestComplaintInitiateResponse(
        success=True,
        submissionToken=str(pending.submission_token),
        expiresInSeconds=dispatch.expiresInSeconds,
        resendCooldownSeconds=dispatch.resendCooldownSeconds,
        deliveryMode=dispatch.deliveryMode,
        message=dispatch.message,
    )


def verify_guest_and_submit_complaint(
    db: Session,
    settings: Settings,
    payload: GuestComplaintVerifyRequest,
) -> ComplaintSubmissionResponse:
    """
    Atomically verify mobile OTP and register complaint:
    - Flow B (unregistered): create/activate verified citizen user + complaint.
    - Flow C (registered logged-out): reuse existing verified user without modifying
      saved profile data and link the complaint to their user_id.
    If DB insertion fails, roll back the entire transaction so the OTP is NOT consumed.
    """
    now = datetime.now(timezone.utc)
    pending = pending_submission_repository.get_by_token(
        db, payload.submissionToken, for_update=True
    )
    if pending is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pending submission not found or has expired.",
        )

    if pending.completed_complaint_id is not None:
        # Verify caller owns the exact submission_token + matching OTP before returning original ID
        auth_service.verify_guest_otp_for_submission(
            db,
            settings=settings,
            mobile_number=pending.mobile_number,
            otp=payload.otp,
            expected_otp_id=pending.otp_id,
            allow_already_consumed=True,
        )
        existing_complaint = complaint_repository.get_complaint_by_id(
            db, pending.completed_complaint_id
        )
        if (
            existing_complaint is not None
            and existing_complaint.user_id == pending.completed_user_id
        ):
            return _to_submission_response(
                existing_complaint,
                "Complaint was already registered for this verified submission.",
            )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This submission has already been processed.",
        )

    if pending.expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This pending complaint draft has expired. Please submit again.",
        )

    # Marks OTP consumed inside current uncommitted transaction
    auth_service.verify_guest_otp_for_submission(
        db,
        settings=settings,
        mobile_number=pending.mobile_number,
        otp=payload.otp,
        expected_otp_id=pending.otp_id,
        allow_already_consumed=False,
    )

    draft = GuestComplaintInitiateRequest.model_validate(pending.payload_json)
    reasons = guard.submission(draft)
    reasons.update(set(pending.payload_json.get("_guard", [])) & guard.RULES.keys())
    _validate_category(db, draft)
    snapshot = draft.citizenSnapshot

    try:
        existing_user = auth_repository.get_registered_user_by_mobile(
            db, pending.mobile_number
        )
        if existing_user is not None and existing_user.role != "citizen":
            raise HTTPException(403, "Use a citizen account for guest submission.")
        if existing_user is not None and existing_user.is_mobile_verified:
            if not existing_user.is_active:
                db.rollback()
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Account is disabled.",
                )
            # Flow C: reuse existing registered user without overwriting profile
            target_user = existing_user
        else:
            candidate_email = str(snapshot.email).lower() if snapshot.email else None
            if candidate_email:
                email_owner = auth_repository.get_registered_user_by_email(
                    db, candidate_email
                )
                if email_owner is not None and (
                    existing_user is None or email_owner.user_id != existing_user.user_id
                ):
                    db.rollback()
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=(
                            "This email address is already registered to another account. "
                            "Please log in with that account or submit without changing email."
                        ),
                    )
            if existing_user is not None:
                existing_user.full_name = snapshot.fullName
                existing_user.email = candidate_email
                existing_user.preferred_language = snapshot.preferredLanguage
                existing_user.is_registered_account = True
                existing_user.is_mobile_verified = True
                existing_user.verified_at = now
                db.flush()
                target_user = existing_user
            else:
                target_user = User(
                    full_name=snapshot.fullName,
                    mobile_number=pending.mobile_number,
                    email=candidate_email,
                    preferred_language=snapshot.preferredLanguage,
                    role="citizen",
                    is_registered_account=True,
                    is_mobile_verified=True,
                    verified_at=now,
                )
                db.add(target_user)
                db.flush()

        existing_complaint = complaint_repository.get_complaint_by_user_and_idempotency(
            db, target_user.user_id, draft.idempotencyKey
        )
        if existing_complaint is not None:
            pending.completed_complaint_id = existing_complaint.complaint_id
            pending.completed_user_id = target_user.user_id
            db.commit()
            return _to_submission_response(
                existing_complaint,
                "Complaint was already registered for this verified submission.",
            )

        complaint: Optional[Complaint] = None
        for attempt in range(3):
            complaint_id = _generate_complaint_id()
            try:
                with db.begin_nested():
                    complaint = complaint_repository.create_complaint_for_user(
                        db,
                        user_id=target_user.user_id,
                        payload=draft,
                        complaint_id=complaint_id,
                        idempotency_key=draft.idempotencyKey,
                    )
                break
            except IntegrityError:
                if attempt == 2:
                    raise

        if complaint is None:
            raise SQLAlchemyError("Failed to create complaint record.")

        automatic(db, complaint, draft.coordinationToken, filtered=bool(reasons))
        guard.audit(draft.inputMethod + "Submit", reasons, "filtered", complaint.complaint_id, db)
        pending.completed_complaint_id = complaint.complaint_id
        pending.completed_user_id = target_user.user_id
        db.commit()
        db.refresh(complaint)
        return _to_submission_response(
            complaint,
            "Mobile number verified and complaint permanently stored in PostgreSQL.",
        )
    except HTTPException:
        raise
    except SQLAlchemyError as exc:
        db.rollback()
        logger.error("Atomic guest complaint verification failed (%s).", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Database storage failed; your complaint was not registered and OTP was "
                "not consumed. Please retry."
            ),
        )


def resend_guest_complaint_otp(
    db: Session,
    settings: Settings,
    payload: GuestComplaintResendRequest,
) -> OtpDispatchResponse:
    now = datetime.now(timezone.utc)
    pending = pending_submission_repository.get_by_token(
        db, payload.submissionToken, for_update=True
    )
    if pending is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pending submission not found.",
        )
    if pending.completed_complaint_id is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This submission has already been verified and completed.",
        )
    if pending.expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="This pending complaint draft has expired. Please start again.",
        )

    dispatch, otp_record = auth_service.issue_guest_complaint_otp(
        db, settings=settings, mobile_number=pending.mobile_number
    )
    pending.otp_id = otp_record.otp_id
    db.commit()
    return dispatch


def get_authorized_complaint(
    db: Session, complaint_id: str, current_user: User
) -> ComplaintSummaryOut:
    complaint = complaint_repository.get_complaint_by_id(db, complaint_id)
    if complaint is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Complaint not found.",
        )

    if current_user.role == "admin":
        return staff_summary(complaint)

    if current_user.role == "officer":
        if complaint_repository.officer_cases(db, current_user).filter(
                Complaint.complaint_id == complaint_id).first():
            return staff_summary(complaint)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Complaint outside your assigned scope.",
        )

    # Citizen role: strictly own complaints only
    if complaint.user_id != current_user.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access another citizen's complaint.",
        )

    return to_complaint_summary_out(complaint)


def get_citizen_complaints(db: Session, current_user: User) -> list[ComplaintSummaryOut]:
    rows = complaint_repository.list_complaints_by_user(db, current_user.user_id)
    return [to_complaint_summary_out(c) for c in rows]


def get_officer_department_complaints(
    db: Session, current_user: User
) -> list[OfficerComplaintOut]:
    if not current_user.department_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Officer account has no assigned department.",
        )
    from sqlalchemy.orm import joinedload
    rows = complaint_repository.officer_cases(db, current_user).options(
        joinedload(Complaint.user)).order_by(Complaint.created_at.desc()).all()
    return [to_officer_complaint_out(c) for c in rows]


def officer_update_complaint(
    db: Session,
    complaint_id: str,
    current_user: User,
    payload: OfficerComplaintUpdateRequest,
) -> OfficerComplaintOut:
    from services.cases import locked_case, update_status

    case = locked_case(db, complaint_id, current_user)
    return to_officer_complaint_out(update_status(db, current_user, case, payload))


def track_complaint_public(
    db: Session,
    settings: Settings,
    payload: PublicTrackComplaintRequest,
    client_ip: str,
) -> PublicTrackComplaintResponse:
    """
    Public complaint tracking lookup backed by PostgreSQL.
    - Requires BOTH complaint_id and linked user's mobile_number to match.
    - Applies DB-backed rate limiting against brute-force guessing.
    - Never reveals whether an ID exists if mobile_number does not match.
    - Never exposes PII or internal officerNotes.
    """
    now = datetime.now(timezone.utc)
    rate_key = f"track:{client_ip}"
    limit_record = auth_repository.get_rate_limit(db, rate_key)
    if limit_record and limit_record.locked_until and limit_record.locked_until > now:
        remaining = int((limit_record.locked_until - now).total_seconds()) + 1
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many tracking attempts. Please try again in {remaining} seconds.",
        )

    complaint = complaint_repository.get_complaint_for_public_tracking(
        db,
        complaint_id=payload.complaintId,
        mobile_number=payload.mobileNumber,
    )

    if complaint is None:
        window_cutoff = now - timedelta(seconds=settings.login_lockout_seconds)
        if limit_record is None or limit_record.window_started_at < window_cutoff:
            attempt_count = 1
            window_start = now
        else:
            attempt_count = limit_record.attempt_count + 1
            window_start = limit_record.window_started_at

        locked_until = (
            now + timedelta(seconds=settings.login_lockout_seconds)
            if attempt_count >= settings.login_max_failures
            else None
        )
        auth_repository.upsert_rate_limit(
            db,
            rate_key=rate_key,
            attempt_count=attempt_count,
            window_started_at=window_start,
            locked_until=locked_until,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No matching complaint found for the provided Tracking ID and registered mobile number.",
        )

    auth_repository.reset_rate_limit(db, rate_key)
    db.commit()

    dept_id = complaint.department_id
    return PublicTrackComplaintResponse(
        complaintId=complaint.complaint_id,
        departmentId=dept_id,
        status=complaint.status,  # type: ignore[arg-type]
        createdAt=complaint.created_at.isoformat(),
        updatedAt=complaint.updated_at.isoformat(),
        statusSummary=PUBLIC_STATUS_SUMMARIES.get(
            complaint.status,
            "Complaint status is updated in the system.",
        ),
    )
