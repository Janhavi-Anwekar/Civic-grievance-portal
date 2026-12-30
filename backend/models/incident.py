"""One current membership per complaint. Group status is derived from live cases."""
from uuid import uuid4

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB
from db.base import Base


class Member(Base):
    __tablename__ = "incident_members"
    complaint_id = sa.Column(sa.String(32), sa.ForeignKey("complaints.complaint_id", ondelete="CASCADE"), primary_key=True)
    incident_id = sa.Column(sa.UUID, default=uuid4, nullable=False)
    latitude = sa.Column(sa.Float)
    longitude = sa.Column(sa.Float)
    occurred_at = sa.Column(sa.DateTime(timezone=True))
    approximate = sa.Column(sa.Boolean, default=False, nullable=False)
    asset = sa.Column(sa.String(48))
    vector = sa.Column(sa.ARRAY(sa.REAL))
    state = sa.Column(sa.Text, default="pending", nullable=False)
    candidate = sa.Column(sa.UUID)
    evidence = sa.Column(JSONB, default=dict, nullable=False)
    revision = sa.Column(sa.Integer, default=1, nullable=False)
    __table_args__ = (
        sa.Index("ix_incident_group", "incident_id"),
        sa.Index("ix_incident_pending", "state", postgresql_where=sa.text("state='pending'")),
        sa.CheckConstraint("(latitude IS NULL) = (longitude IS NULL)"),
        sa.CheckConstraint("latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180"),
        sa.CheckConstraint("state IN ('pending','separate','automatic','review','linked','dismissed','separated','excluded')"),
    )


class Decision(Base):
    __tablename__ = "incident_decisions"
    id = sa.Column(sa.BigInteger, primary_key=True)
    complaint_id = sa.Column(sa.String(32), sa.ForeignKey("incident_members.complaint_id", ondelete="CASCADE"), nullable=False)
    previous_id = sa.Column(sa.UUID)
    incident_id = sa.Column(sa.UUID, nullable=False)
    candidate = sa.Column(sa.UUID)
    action = sa.Column(sa.Text, nullable=False)
    evidence = sa.Column(JSONB, nullable=False)
    actor = sa.Column(sa.UUID, sa.ForeignKey("staff_accounts.user_id", ondelete="SET NULL"))
    created_at = sa.Column(sa.DateTime(timezone=True), server_default=sa.func.now())
    __table_args__ = (sa.Index("ix_incident_history", "complaint_id", "id"),)
