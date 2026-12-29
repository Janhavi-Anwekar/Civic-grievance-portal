from datetime import datetime, timedelta, timezone
import logging
from typing import Optional
import uuid
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from config.settings import Settings
from models.auth import AuthSession, OtpVerification
from models.user import User
from repositories import auth_repository
from schemas.auth import (
    AdminUserRoleUpdateRequest,
    AuthSessionResponse,
    LoginRequestOtpRequest,
    OtpDispatchResponse,
    ProfileUpdateRequest,
    RegisterStartRequest,
    ResendOtpRequest,
    UserProfileOut,
    VerifyOtpRequest,
)
from services.security import (
    generate_csrf_token,
    generate_numeric_otp,
    generate_session_token,
    hash_otp,
    hash_password,
    hash_session_token,
    verify_otp_hash,
)
from services.sms_provider import get_sms_provider

logger = logging.getLogger(__name__)


def to_user_profile_out(user: User) -> UserProfileOut:
    return UserProfileOut(
        userId=str(user.user_id),
        fullName=user.full_name,
        mobileNumber=user.mobile_number,
        email=user.email,
        address=user.address,
        preferredLanguage=user.preferred_language,  # type: ignore[arg-type]
        role=user.role,  # type: ignore[arg-type]
        departmentId=user.department_id,
        isMobileVerified=user.is_mobile_verified,
        createdAt=user.created_at.isoformat(),
    )


def _check_brute_force_lock(db: Session, rate_key: str, now: datetime) -> None:
    record = auth_repository.get_rate_limit(db, rate_key)
    if record and record.locked_until and record.locked_until > now:
        remaining = int((record.locked_until - now).total_seconds()) + 1
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many failed attempts. Please try again in {remaining} seconds.",
        )


def _record_failed_attempt(
    db: Session,
    rate_key: str,
    now: datetime,
    max_failures: int,
    lockout_seconds: int,
) -> None:
    record = auth_repository.get_rate_limit(db, rate_key)
    window_cutoff = now - timedelta(seconds=lockout_seconds)

    if record is None or record.window_started_at < window_cutoff:
        attempt_count = 1
        window_start = now
    else:
        attempt_count = record.attempt_count + 1
        window_start = record.window_started_at

    locked_until = (
        now + timedelta(seconds=lockout_seconds)
        if attempt_count >= max_failures
        else None
    )
    auth_repository.upsert_rate_limit(
        db,
        rate_key=rate_key,
        attempt_count=attempt_count,
        window_started_at=window_start,
        locked_until=locked_until,
    )


def _create_and_send_otp_record(
    db: Session,
    settings: Settings,
    user_id: Optional[uuid.UUID],
    mobile_number: str,
    purpose: str,
    commit: bool = True,
) -> tuple[OtpDispatchResponse, OtpVerification]:
    now = datetime.now(timezone.utc)
    latest = auth_repository.get_latest_otp(db, mobile_number, purpose)

    if latest is not None:
        elapsed = (now - latest.last_sent_at).total_seconds()
        if elapsed < settings.otp_resend_cooldown_seconds:
            wait_sec = int(settings.otp_resend_cooldown_seconds - elapsed) + 1
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Please wait {wait_sec} seconds before requesting another OTP.",
            )

    hour_ago = now - timedelta(hours=1)
    sent_last_hour = auth_repository.count_otps_since(
        db, mobile_number, purpose, hour_ago
    )
    if sent_last_hour >= settings.otp_max_resends_per_hour:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Hourly OTP request limit reached. Please try again later.",
        )

    otp = generate_numeric_otp(6)
    otp_hash = hash_otp(otp, mobile_number, purpose, settings.get_auth_secret())
    expires_at = now + timedelta(seconds=settings.otp_expiry_seconds)
    resend_count = (latest.resend_count + 1) if latest else 0

    auth_repository.invalidate_unconsumed_otps(db, mobile_number, purpose, now)
    record = auth_repository.create_otp_record(
        db,
        user_id=user_id,
        mobile_number=mobile_number,
        purpose=purpose,
        otp_hash=otp_hash,
        expires_at=expires_at,
        max_attempts=settings.otp_max_attempts,
        resend_count=resend_count,
        sent_at=now,
    )

    sms_provider = get_sms_provider(settings)
    result = sms_provider.send_otp(mobile_number, otp, purpose)
    if not result.delivered:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=result.error_message or "Unable to deliver OTP via SMS.",
        )

    if commit:
        db.commit()

    dispatch = OtpDispatchResponse(
        success=True,
        message=(
            "OTP recorded in local development log."
            if result.dev_mode
            else "OTP sent to your registered mobile number."
        ),
        expiresInSeconds=settings.otp_expiry_seconds,
        resendCooldownSeconds=settings.otp_resend_cooldown_seconds,
        deliveryMode="dev_local_file" if result.dev_mode else "sms",
    )
    return dispatch, record


def _issue_and_send_otp(
    db: Session,
    settings: Settings,
    user: User,
    mobile_number: str,
    purpose: str,
) -> OtpDispatchResponse:
    dispatch, _ = _create_and_send_otp_record(
        db,
        settings=settings,
        user_id=user.user_id,
        mobile_number=mobile_number,
        purpose=purpose,
        commit=True,
    )
    return dispatch


def issue_guest_complaint_otp(
    db: Session,
    settings: Settings,
    mobile_number: str,
) -> tuple[OtpDispatchResponse, OtpVerification]:
    """Issue a guest complaint_submit OTP without linking a user before verification."""
    return _create_and_send_otp_record(
        db,
        settings=settings,
        user_id=None,
        mobile_number=mobile_number,
        purpose="complaint_submit",
        commit=False,
    )


def start_citizen_registration(
    db: Session,
    settings: Settings,
    payload: RegisterStartRequest,
) -> OtpDispatchResponse:
    existing = auth_repository.get_registered_user_by_mobile(db, payload.mobileNumber)
    if existing is not None and (existing.role != "citizen" or existing.is_mobile_verified):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This mobile number is already registered. Please log in.",
        )

    if payload.email:
        email_owner = auth_repository.get_registered_user_by_email(
            db, str(payload.email)
        )
        if email_owner is not None and (
            existing is None or email_owner.user_id != existing.user_id
        ):
            if email_owner.role != "citizen" or email_owner.is_mobile_verified:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This email address is already registered to another account.",
                )
            # Clear unverified stale email so partial unique index allows reuse
            email_owner.email = None
            db.flush()

    pw_hash = hash_password(payload.password) if payload.password else None
    try:
        citizen = auth_repository.upsert_pending_citizen(db, payload, pw_hash)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Mobile number or email address is already registered.",
        )
    return _issue_and_send_otp(
        db,
        settings=settings,
        user=citizen,
        mobile_number=citizen.mobile_number,
        purpose="register",
    )


def _verify_otp_record(
    db: Session,
    settings: Settings,
    mobile_number: str,
    otp: str,
    purpose: str,
) -> None:
    now = datetime.now(timezone.utc)
    rate_key = f"otp_verify:{purpose}:{mobile_number}"
    _check_brute_force_lock(db, rate_key, now)

    record = auth_repository.get_latest_otp(db, mobile_number, purpose)
    if record is None or record.consumed_at is not None:
        _record_failed_attempt(
            db,
            rate_key,
            now,
            settings.login_max_failures,
            settings.login_lockout_seconds,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found. Please request a new OTP.",
        )

    if record.expires_at <= now:
        record.consumed_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP has expired. Please request a new OTP.",
        )

    if record.attempt_count >= record.max_attempts:
        record.consumed_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum OTP verification attempts exceeded. Please request a new OTP.",
        )

    is_valid = verify_otp_hash(
        otp=otp,
        mobile_number=mobile_number,
        purpose=purpose,
        expected_hash=record.otp_hash,
        secret=settings.get_auth_secret(),
    )
    if not is_valid:
        record.attempt_count += 1
        if record.attempt_count >= record.max_attempts:
            record.consumed_at = now
        _record_failed_attempt(
            db,
            rate_key,
            now,
            settings.login_max_failures,
            settings.login_lockout_seconds,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid OTP code.",
        )

    record.consumed_at = now
    auth_repository.reset_rate_limit(db, rate_key)


def _create_user_session(
    db: Session,
    settings: Settings,
    user: User,
) -> tuple[str, AuthSession, AuthSessionResponse]:
    now = datetime.now(timezone.utc)
    raw_token = generate_session_token()
    token_hash = hash_session_token(raw_token)
    csrf_token = generate_csrf_token()
    ttl = settings.session_ttl_minutes
    expires_at = now + timedelta(minutes=ttl if user.role == "citizen" else min(ttl, 60))

    session = auth_repository.create_auth_session(
        db,
        user_id=user.user_id,
        token_hash=token_hash,
        csrf_token=csrf_token,
        expires_at=expires_at,
        now=now,
    )
    db.commit()
    db.refresh(user)
    return (
        raw_token,
        session,
        AuthSessionResponse(
            success=True,
            user=to_user_profile_out(user),
            csrfToken=csrf_token,
        ),
    )


def verify_registration_otp(
    db: Session,
    settings: Settings,
    payload: VerifyOtpRequest,
) -> tuple[str, AuthSession, AuthSessionResponse]:
    user = auth_repository.get_registered_user_by_mobile(db, payload.mobileNumber)
    if user and user.role != "citizen":
        raise HTTPException(403, "Staff must use staff sign-in.")
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No pending registration found for this mobile number.",
        )
    if user.is_mobile_verified:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Account is already verified. Please log in.",
        )

    _verify_otp_record(
        db,
        settings=settings,
        mobile_number=payload.mobileNumber,
        otp=payload.otp,
        purpose="register",
    )

    now = datetime.now(timezone.utc)
    user.is_mobile_verified = True
    user.verified_at = now
    return _create_user_session(db, settings, user)


def resend_otp(
    db: Session,
    settings: Settings,
    payload: ResendOtpRequest,
) -> OtpDispatchResponse:
    user = auth_repository.get_registered_user_by_mobile(db, payload.mobileNumber)
    if user and user.role != "citizen":
        raise HTTPException(403, "Staff must use staff sign-in.")
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No registered account found for this mobile number.",
        )
    if payload.purpose == "register" and user.is_mobile_verified:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Account is already verified. Please log in.",
        )
    if payload.purpose == "login" and not user.is_mobile_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Mobile number is not verified. Complete registration first.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is disabled.",
        )

    return _issue_and_send_otp(
        db,
        settings=settings,
        user=user,
        mobile_number=user.mobile_number,
        purpose=payload.purpose,
    )


def request_login_otp(
    db: Session,
    settings: Settings,
    payload: LoginRequestOtpRequest,
) -> OtpDispatchResponse:
    now = datetime.now(timezone.utc)
    rate_key = f"login_req:{payload.mobileNumber}"
    _check_brute_force_lock(db, rate_key, now)

    user = auth_repository.get_registered_user_by_mobile(db, payload.mobileNumber)
    if user and user.role != "citizen":
        raise HTTPException(403, "Staff must use staff sign-in.")
    if user is None or not user.is_mobile_verified:
        _record_failed_attempt(
            db,
            rate_key,
            now,
            settings.login_max_failures,
            settings.login_lockout_seconds,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No verified account found for this mobile number. Please register first.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is disabled.",
        )

    auth_repository.reset_rate_limit(db, rate_key)
    return _issue_and_send_otp(
        db,
        settings=settings,
        user=user,
        mobile_number=user.mobile_number,
        purpose="login",
    )


def verify_login_otp(
    db: Session,
    settings: Settings,
    payload: VerifyOtpRequest,
) -> tuple[str, AuthSession, AuthSessionResponse]:
    now = datetime.now(timezone.utc)
    rate_key = f"otp_verify:login:{payload.mobileNumber}"
    _check_brute_force_lock(db, rate_key, now)

    user = auth_repository.get_registered_user_by_mobile(db, payload.mobileNumber)
    if user and user.role != "citizen":
        raise HTTPException(403, "Staff must use staff sign-in.")
    if user is None or not user.is_mobile_verified or not user.is_active:
        _record_failed_attempt(
            db,
            rate_key,
            now,
            settings.login_max_failures,
            settings.login_lockout_seconds,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid login credentials or unverified account.",
        )

    _verify_otp_record(
        db,
        settings=settings,
        mobile_number=payload.mobileNumber,
        otp=payload.otp,
        purpose="login",
    )
    return _create_user_session(db, settings, user)


def revoke_session_by_raw_token(db: Session, raw_token: str) -> None:
    token_hash = hash_session_token(raw_token)
    session = auth_repository.get_session_by_token_hash(db, token_hash)
    if session is not None and session.revoked_at is None:
        session.revoked_at = datetime.now(timezone.utc)
        db.commit()


def update_own_profile(
    db: Session,
    user: User,
    payload: ProfileUpdateRequest,
) -> UserProfileOut:
    if "email" in payload.model_fields_set and payload.email:
        email_owner = auth_repository.get_registered_user_by_email(
            db, str(payload.email)
        )
        if email_owner is not None and email_owner.user_id != user.user_id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email address is already registered to another account.",
            )

    try:
        updated = auth_repository.update_user_profile(db, user, payload)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This email address is already registered to another account.",
        )
    db.refresh(updated)
    return to_user_profile_out(updated)


def admin_update_user_role(
    db: Session,
    target_user_id: uuid.UUID,
    payload: AdminUserRoleUpdateRequest,
) -> UserProfileOut:
    user = auth_repository.get_user_by_id(db, target_user_id)
    if user is None or not user.is_registered_account:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Registered user account not found.",
        )
    if payload.role == "officer" and not payload.departmentId:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="departmentId is required when assigning the officer role.",
        )
    user.role = payload.role
    user.department_id = payload.departmentId if payload.role == "officer" else None
    if payload.isActive is not None:
        user.is_active = payload.isActive
    db.commit()
    db.refresh(user)
    return to_user_profile_out(user)


def verify_guest_otp_for_submission(
    db: Session,
    settings: Settings,
    mobile_number: str,
    otp: str,
    expected_otp_id: Optional[uuid.UUID] = None,
    allow_already_consumed: bool = False,
) -> OtpVerification:
    """
    Verify OTP for a pending guest/logged-out complaint submission.
    Leaves `record.consumed_at` uncommitted so caller commits atomically with user/complaint.
    When `allow_already_consumed=True` (idempotent retry on completed submission),
    requires matching `expected_otp_id` and valid OTP hash without re-consuming.
    """
    now = datetime.now(timezone.utc)
    rate_key = f"otp_verify:complaint_submit:{mobile_number}"
    _check_brute_force_lock(db, rate_key, now)

    record = (
        auth_repository.get_otp_by_id(db, expected_otp_id)
        if expected_otp_id is not None
        else auth_repository.get_latest_otp(db, mobile_number, "complaint_submit")
    )
    if (
        record is None
        or record.mobile_number != mobile_number
        or record.purpose != "complaint_submit"
    ):
        _record_failed_attempt(
            db,
            rate_key,
            now,
            settings.login_max_failures,
            settings.login_lockout_seconds,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found. Please request a new OTP.",
        )

    if not allow_already_consumed and record.consumed_at is not None:
        _record_failed_attempt(
            db,
            rate_key,
            now,
            settings.login_max_failures,
            settings.login_lockout_seconds,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found. Please request a new OTP.",
        )

    if not allow_already_consumed and record.expires_at <= now:
        record.consumed_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="OTP has expired. Please request a new OTP.",
        )

    if not allow_already_consumed and record.attempt_count >= record.max_attempts:
        record.consumed_at = now
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Maximum OTP verification attempts exceeded. Please request a new OTP.",
        )

    is_valid = verify_otp_hash(
        otp=otp,
        mobile_number=mobile_number,
        purpose="complaint_submit",
        expected_hash=record.otp_hash,
        secret=settings.get_auth_secret(),
    )
    if not is_valid:
        if not allow_already_consumed:
            record.attempt_count += 1
            if record.attempt_count >= record.max_attempts:
                record.consumed_at = now
        _record_failed_attempt(
            db,
            rate_key,
            now,
            settings.login_max_failures,
            settings.login_lockout_seconds,
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid OTP code.",
        )

    if not allow_already_consumed:
        record.consumed_at = now
        auth_repository.reset_rate_limit(db, rate_key)
    return record
