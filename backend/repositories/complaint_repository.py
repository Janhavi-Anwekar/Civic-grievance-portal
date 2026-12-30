from typing import Optional
import uuid
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload
from models.complaint import Complaint
from models.staff import Officer
from models.user import User
from services.department_ids import OFFICIAL_IDS
from schemas.complaint import ComplaintSubmissionRequest


def get_complaint_by_user_and_idempotency(
    db: Session,
    user_id: uuid.UUID,
    idempotency_key: str,
) -> Optional[Complaint]:
    return (
        db.query(Complaint)
        .filter(
            Complaint.user_id == user_id,
            Complaint.idempotency_key == idempotency_key,
        )
        .first()
    )


def create_complaint_for_user(
    db: Session,
    user_id: uuid.UUID,
    payload: ComplaintSubmissionRequest,
    complaint_id: str,
    idempotency_key: Optional[str] = None,
) -> Complaint:
    assigned_department = payload.preferredDepartmentId if payload.preferredDepartmentId in OFFICIAL_IDS else None
    complaint = Complaint(
        complaint_id=complaint_id,
        user_id=user_id,
        title=payload.title,
        description=payload.description,
        category_id=payload.categoryId,
        category=payload.category,
        subcategory=payload.subcategory,
        department_id=assigned_department,
        official_department_id=OFFICIAL_IDS.get(assigned_department),
        location_address=payload.location.address,
        location_city=payload.location.city or "",
        location_area=payload.location.area or "",
        location_ward=payload.location.wardNumber,
        duration=payload.durationOfProblem,
        affected_count=payload.affectedCount,
        input_language=payload.inputLanguage,
        input_method=payload.inputMethod,
        idempotency_key=idempotency_key,
        status="submitted",
    )
    db.add(complaint)
    db.flush()
    from models.incident import Member
    point = payload.location.point
    db.add(Member(complaint_id=complaint_id, occurred_at=payload.occurredAt,
                  approximate=payload.approximateTime, asset=(payload.infrastructureId or "").upper() or None,
                  latitude=round(point.lat, 4) if point else None, longitude=round(point.lon, 4) if point else None))
    from services.escalation import period
    complaint.service_due_at = complaint.created_at + period(db, complaint)
    return complaint


def create_user_and_complaint(
    db: Session,
    payload: ComplaintSubmissionRequest,
    complaint_id: str,
    authenticated_user: Optional[User] = None,
) -> tuple[User, Complaint]:
    """
    Persist a complaint inside the caller's database transaction.
    """
    if authenticated_user is not None:
        citizen = authenticated_user
    else:
        if payload.citizenSnapshot is None:
            raise ValueError("citizenSnapshot is required when creating a user.")
        citizen = User(
            full_name=payload.citizenSnapshot.fullName,
            mobile_number=payload.citizenSnapshot.mobileNumber,
            email=str(payload.citizenSnapshot.email)
            if payload.citizenSnapshot.email
            else None,
            preferred_language=payload.citizenSnapshot.preferredLanguage,
            role="citizen",
            is_registered_account=False,
            is_mobile_verified=False,
        )
        db.add(citizen)
        db.flush()

    complaint = create_complaint_for_user(
        db,
        user_id=citizen.user_id,
        payload=payload,
        complaint_id=complaint_id,
        idempotency_key=payload.idempotencyKey,
    )
    return citizen, complaint


def get_complaint_by_id(db: Session, complaint_id: str) -> Optional[Complaint]:
    return (
        db.query(Complaint)
        .options(joinedload(Complaint.user))
        .filter(Complaint.complaint_id == complaint_id)
        .first()
    )


def get_complaint_for_public_tracking(
    db: Session, complaint_id: str, mobile_number: str
) -> Optional[Complaint]:
    """
    Fetch a complaint strictly when BOTH the normalized complaint_id and the
    linked citizen's normalized mobile_number match in PostgreSQL.
    """
    return (
        db.query(Complaint)
        .join(User, Complaint.user_id == User.user_id)
        .filter(
            func.upper(Complaint.complaint_id) == complaint_id,
            User.mobile_number == mobile_number,
        )
        .first()
    )


def list_complaints_by_user(db: Session, user_id: uuid.UUID) -> list[Complaint]:
    return (
        db.query(Complaint)
        .filter(Complaint.user_id == user_id)
        .order_by(Complaint.created_at.desc())
        .all()
    )


def officer_cases(db: Session, actor: User):
    """Duty officers share routine work. Escalations belong to their named recipient."""
    return db.query(Complaint).join(Officer, Officer.department_id == Complaint.official_department_id).filter(
        Officer.user_id == actor.user_id,
        Complaint.department_id == actor.department_id,
        Complaint.department_id.isnot(None),
        Complaint.escalation_level == Officer.escalation_level,
        (Officer.escalation_level == 0) | (Complaint.assigned_officer_id == Officer.officer_id),
    )


def list_all_complaints(db: Session) -> list[Complaint]:
    return (
        db.query(Complaint)
        .options(joinedload(Complaint.user))
        .order_by(Complaint.created_at.desc())
        .all()
    )


def update_complaint_by_officer(
    db: Session,
    complaint: Complaint,
    new_status: str,
    officer_notes: Optional[str],
    new_department_id: Optional[str] = None,
) -> Complaint:
    complaint.status = new_status
    if officer_notes is not None:
        complaint.officer_notes = officer_notes
    if new_department_id is not None:
        complaint.department_id = new_department_id
        complaint.official_department_id = OFFICIAL_IDS.get(new_department_id)
    db.flush()
    return complaint
