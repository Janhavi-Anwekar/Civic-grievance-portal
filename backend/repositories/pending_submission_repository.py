from datetime import datetime
from typing import Any, Optional
import uuid

from sqlalchemy.orm import Session

from models.pending_submission import PendingComplaintSubmission


def get_by_token(
    db: Session,
    submission_token: uuid.UUID,
    for_update: bool = False,
) -> Optional[PendingComplaintSubmission]:
    query = db.query(PendingComplaintSubmission).filter(
        PendingComplaintSubmission.submission_token == submission_token
    )
    if for_update:
        query = query.with_for_update()
    return query.first()


def get_by_mobile_and_idempotency(
    db: Session,
    mobile_number: str,
    idempotency_key: str,
    for_update: bool = False,
) -> Optional[PendingComplaintSubmission]:
    query = db.query(PendingComplaintSubmission).filter(
        PendingComplaintSubmission.mobile_number == mobile_number,
        PendingComplaintSubmission.idempotency_key == idempotency_key,
    )
    if for_update:
        query = query.with_for_update()
    return query.first()


def create_or_refresh_pending(
    db: Session,
    mobile_number: str,
    idempotency_key: str,
    payload_json: dict[str, Any],
    expires_at: datetime,
) -> PendingComplaintSubmission:
    existing = get_by_mobile_and_idempotency(
        db, mobile_number=mobile_number, idempotency_key=idempotency_key, for_update=True
    )
    if existing is not None and existing.completed_complaint_id is None:
        existing.payload_json = payload_json
        existing.expires_at = expires_at
        db.flush()
        return existing

    if existing is not None and existing.completed_complaint_id is not None:
        # Caller must use the original submission_token to retry a completed submission.
        # Issue a fresh record only if this was a distinct submission; preserve completed row.
        record = PendingComplaintSubmission(
            submission_token=uuid.uuid4(),
            mobile_number=mobile_number,
            idempotency_key=f"{idempotency_key}:{uuid.uuid4().hex[:12]}",
            payload_json=payload_json,
            expires_at=expires_at,
        )
        db.add(record)
        db.flush()
        return record

    record = PendingComplaintSubmission(
        submission_token=uuid.uuid4(),
        mobile_number=mobile_number,
        idempotency_key=idempotency_key,
        payload_json=payload_json,
        expires_at=expires_at,
    )
    db.add(record)
    db.flush()
    return record
