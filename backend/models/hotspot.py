import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB
from db.base import Base


class HotspotReview(Base):
    __tablename__ = "hotspot_reviews"
    fingerprint = sa.Column(sa.String(64), primary_key=True)
    complaint_id = sa.Column(sa.String(32), sa.ForeignKey("complaints.complaint_id"), nullable=False)
    finding = sa.Column(JSONB, nullable=False)
    decision = sa.Column(sa.String(16))
    reviewed_by = sa.Column(sa.UUID, sa.ForeignKey("staff_accounts.user_id"))
    reviewed_at = sa.Column(sa.DateTime(timezone=True))
    created_at = sa.Column(sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now())
    __table_args__ = (
        sa.Index("ix_hotspot_case", "complaint_id"),
        sa.CheckConstraint("decision IN ('inspect','dismiss')"),
        sa.CheckConstraint("(decision IS NULL) = (reviewed_by IS NULL) AND (decision IS NULL) = (reviewed_at IS NULL)"),
    )
