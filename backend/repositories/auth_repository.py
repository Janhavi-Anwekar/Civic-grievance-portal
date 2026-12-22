from datetime import datetime
from typing import Optional
import uuid
from sqlalchemy import func
from sqlalchemy.orm import Session
from models.auth import AuthRateLimit, AuthSession, OtpVerification
from models.user import User
from schemas.auth import ProfileUpdateRequest, RegisterStartRequest


def get_registered_user_by_mobile(db: Session, mobile_number: str) -> Optional[User]:
    return (
        db.query(User)
        .filter(
            User.mobile_number == mobile_number,
            User.is_registered_account.is_(True),
        )
        .first()
    )


def get_registered_user_by_email(db: Session, email: str) -> Optional[User]:
    normalized = email.strip().lower()
    return (
        db.query(User)
        .filter(
            func.lower(User.email) == normalized,
            User.is_registered_account.is_(True),
        )
        .first()
    )


def get_user_by_id(db: Session, user_id: uuid.UUID) -> Optional[User]:
    return db.query(User).filter(User.user_id == user_id).first()


def list_registered_users(db: Session) -> list[User]:
    return (
        db.query(User)
        .filter(User.is_registered_account.is_(True))
        .order_by(User.created_at.desc())
        .all()
    )


def upsert_pending_citizen(
    db: Session,
    payload: RegisterStartRequest,
    password_hash: Optional[str],
) -> User:
    existing = get_registered_user_by_mobile(db, payload.mobileNumber)
    if existing is not None:
        existing.full_name = payload.fullName
        existing.email = str(payload.email) if payload.email else None
        existing.address = payload.address
        existing.preferred_language = payload.preferredLanguage
        existing.role = "citizen"
        existing.department_id = None
        if password_hash is not None:
            existing.password_hash = password_hash
        db.flush()
        return existing

    citizen = User(
        full_name=payload.fullName,
        mobile_number=payload.mobileNumber,
        email=str(payload.email) if payload.email else None,
        address=payload.address,
        preferred_language=payload.preferredLanguage,
        role="citizen",
        department_id=None,
        is_registered_account=True,
        is_mobile_verified=False,
        is_active=True,
        password_hash=password_hash,
    )
    db.add(citizen)
    db.flush()
    return citizen


def update_user_profile(
    db: Session,
    user: User,
    payload: ProfileUpdateRequest,
) -> User:
    if payload.fullName is not None:
        user.full_name = payload.fullName
    if "email" in payload.model_fields_set:
        user.email = str(payload.email) if payload.email else None
    if payload.address is not None:
        user.address = payload.address
    if payload.preferredLanguage is not None:
        user.preferred_language = payload.preferredLanguage
    db.flush()
    return user


def get_otp_by_id(db: Session, otp_id: uuid.UUID) -> Optional[OtpVerification]:
    return (
        db.query(OtpVerification)
        .filter(OtpVerification.otp_id == otp_id)
        .first()
    )


def get_latest_otp(
    db: Session, mobile_number: str, purpose: str
) -> Optional[OtpVerification]:
    return (
        db.query(OtpVerification)
        .filter(
            OtpVerification.mobile_number == mobile_number,
            OtpVerification.purpose == purpose,
        )
        .order_by(OtpVerification.created_at.desc())
        .first()
    )


def count_otps_since(
    db: Session, mobile_number: str, purpose: str, since: datetime
) -> int:
    return (
        db.query(OtpVerification)
        .filter(
            OtpVerification.mobile_number == mobile_number,
            OtpVerification.purpose == purpose,
            OtpVerification.created_at >= since,
        )
        .count()
    )


def invalidate_unconsumed_otps(
    db: Session, mobile_number: str, purpose: str, consumed_at: datetime
) -> None:
    (
        db.query(OtpVerification)
        .filter(
            OtpVerification.mobile_number == mobile_number,
            OtpVerification.purpose == purpose,
            OtpVerification.consumed_at.is_(None),
        )
        .update({"consumed_at": consumed_at}, synchronize_session=False)
    )


def create_otp_record(
    db: Session,
    user_id: Optional[uuid.UUID],
    mobile_number: str,
    purpose: str,
    otp_hash: str,
    expires_at: datetime,
    max_attempts: int,
    resend_count: int,
    sent_at: datetime,
) -> OtpVerification:
    record = OtpVerification(
        user_id=user_id,
        mobile_number=mobile_number,
        purpose=purpose,
        otp_hash=otp_hash,
        expires_at=expires_at,
        attempt_count=0,
        max_attempts=max_attempts,
        resend_count=resend_count,
        last_sent_at=sent_at,
    )
    db.add(record)
    db.flush()
    return record


def create_auth_session(
    db: Session,
    user_id: uuid.UUID,
    token_hash: str,
    csrf_token: str,
    expires_at: datetime,
    now: datetime,
) -> AuthSession:
    session = AuthSession(
        user_id=user_id,
        token_hash=token_hash,
        csrf_token=csrf_token,
        expires_at=expires_at,
        last_seen_at=now,
    )
    db.add(session)
    db.flush()
    return session


def get_session_by_token_hash(db: Session, token_hash: str) -> Optional[AuthSession]:
    return (
        db.query(AuthSession)
        .filter(AuthSession.token_hash == token_hash)
        .first()
    )


def get_rate_limit(db: Session, rate_key: str) -> Optional[AuthRateLimit]:
    return (
        db.query(AuthRateLimit)
        .filter(AuthRateLimit.rate_key == rate_key)
        .first()
    )


def upsert_rate_limit(
    db: Session,
    rate_key: str,
    attempt_count: int,
    window_started_at: datetime,
    locked_until: Optional[datetime],
) -> AuthRateLimit:
    existing = get_rate_limit(db, rate_key)
    if existing is None:
        existing = AuthRateLimit(
            rate_key=rate_key,
            attempt_count=attempt_count,
            window_started_at=window_started_at,
            locked_until=locked_until,
        )
        db.add(existing)
    else:
        existing.attempt_count = attempt_count
        existing.window_started_at = window_started_at
        existing.locked_until = locked_until
    db.flush()
    return existing


def reset_rate_limit(db: Session, rate_key: str) -> None:
    db.query(AuthRateLimit).filter(AuthRateLimit.rate_key == rate_key).delete(
        synchronize_session=False
    )
