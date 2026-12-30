"""In-app reminders. Never change a grievance's status or SLA."""
from datetime import datetime, timedelta, timezone
import sqlalchemy as sa
from db.base import Base
from db.session import get_session_factory
from models.category import Category
from models.complaint import Complaint


class Followup(Base):
    __tablename__ = "citizen_followups"
    id = sa.Column(sa.BigInteger, primary_key=True)
    complaint_id = sa.Column(sa.String(32), sa.ForeignKey("complaints.complaint_id", ondelete="CASCADE"), nullable=False)
    requested_at = sa.Column(sa.DateTime(timezone=True), nullable=False)
    due_at = sa.Column(sa.DateTime(timezone=True), nullable=False)
    urgent = sa.Column(sa.Boolean, nullable=False)
    reminded_at = sa.Column(sa.DateTime(timezone=True))
    flagged_at = sa.Column(sa.DateTime(timezone=True))
    answer = sa.Column(sa.String(16))
    answered_at = sa.Column(sa.DateTime(timezone=True))
    ended_at = sa.Column(sa.DateTime(timezone=True))


def active(db):
    return db.query(Followup).filter(Followup.ended_at.is_(None))


def transition(db, case, status):
    now = datetime.now(timezone.utc)
    row = active(db).filter_by(complaint_id=case.complaint_id).with_for_update().first()
    if status == "awaiting_citizen":
        if row and not row.answer:
            return
        if row:
            row.ended_at = now
            db.flush()
        category = db.get(Category, case.category_id) if case.category_id else None
        urgent = bool(category and category.default_priority in ("HIGH", "CRITICAL"))
        db.add(Followup(complaint_id=case.complaint_id, requested_at=now,
                        due_at=now+delay(urgent), urgent=urgent))
    elif row:
        row.ended_at = now


def delay(urgent):
    return timedelta(hours=4 if urgent else 24)


def remind(row, now):
    if not row.answer and not row.ended_at and not row.reminded_at and now >= row.due_at:
        row.reminded_at = now
        if row.urgent:
            row.flagged_at = now


def sweep(now=None):
    now = now or datetime.now(timezone.utc)
    with get_session_factory().begin() as db:
        rows = active(db).join(Complaint).filter(
            Followup.answer.is_(None), Followup.reminded_at.is_(None), Followup.due_at <= now,
            Complaint.status.notin_(("resolved", "closed", "rejected"))
        ).order_by(Followup.due_at).limit(100).with_for_update(of=Followup, skip_locked=True).all()
        for row in rows:
            remind(row, now)
        return len(rows)


def view(row):
    if not row:
        return None
    return dict(id=row.id, due=row.due_at, reminded=row.reminded_at, answer=row.answer,
                attention=bool(row.flagged_at and not row.answer))


def demo(hours, urgent):
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    row = Followup(id=0, urgent=urgent, due_at=start+delay(urgent))
    now = start + timedelta(hours=hours)
    remind(row, min(row.due_at, now))
    return dict(now=now, status="awaiting_citizen", followup=view(row))
