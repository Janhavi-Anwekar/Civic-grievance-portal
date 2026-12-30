import sqlalchemy as sa
from db.base import Base


class Escalation(Base):
    __tablename__ = "escalation_events"
    id = sa.Column(sa.BigInteger, primary_key=True)
    complaint_id = sa.Column(sa.String(32), sa.ForeignKey("complaints.complaint_id"), nullable=False)
    trigger_key = sa.Column(sa.String(100), nullable=False)
    cause = sa.Column(sa.String(20), nullable=False)
    reason = sa.Column(sa.String(600))
    previous_level = sa.Column(sa.SmallInteger, nullable=False)
    level = sa.Column(sa.SmallInteger, nullable=False)
    previous_owner = sa.Column(sa.UUID, sa.ForeignKey("officers.officer_id"))
    owner = sa.Column(sa.UUID, sa.ForeignKey("officers.officer_id"))
    previous_due = sa.Column(sa.DateTime(timezone=True))
    next_due = sa.Column(sa.DateTime(timezone=True))
    intervention = sa.Column(sa.Boolean, nullable=False)
    occurred_at = sa.Column(sa.DateTime(timezone=True), nullable=False)
    __table_args__ = (sa.UniqueConstraint("complaint_id", "trigger_key"),)
