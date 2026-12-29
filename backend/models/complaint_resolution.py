import uuid

import sqlalchemy as sa
from db.base import Base


class ComplaintResolution(Base):
    __tablename__ = "complaint_resolutions"
    __table_args__ = (
        sa.UniqueConstraint("complaint_id", "resolution_version", name="uq_resolution_version"),
        sa.CheckConstraint("resolution_version > 0 AND btrim(resolution_description) <> ''", name="ck_resolution_content"),
        sa.CheckConstraint("verification_status IN ('pending','verified','rejected','invalidated')", name="ck_resolution_state"),
        sa.CheckConstraint("(verification_status = 'invalidated') = (invalidated_at IS NOT NULL)", name="ck_resolution_invalidated"),
        sa.CheckConstraint("verification_status <> 'verified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)", name="ck_resolution_verified"),
        sa.CheckConstraint("verification_status <> 'rejected' OR (rejected_by IS NOT NULL AND rejected_at IS NOT NULL AND coalesce(btrim(rejection_reason),'') <> '')", name="ck_resolution_rejection"),
        sa.CheckConstraint("resolved_by <> verified_by AND resolved_by <> rejected_by AND resolved_by <> privacy_approved_by", name="ck_resolution_independent"),
        sa.CheckConstraint("privacy_approved_at IS NULL OR (verified_at IS NOT NULL AND privacy_approved_by IS NOT NULL AND sanitized_problem IS NOT NULL AND sanitized_resolution IS NOT NULL)", name="ck_resolution_privacy"),
        sa.Index("ix_resolution_review", "verification_status", "resolved_at"),
    )

    resolution_id = sa.Column(sa.UUID, primary_key=True, default=uuid.uuid4)
    complaint_id = sa.Column(sa.String(32), sa.ForeignKey("complaints.complaint_id"), nullable=False)
    resolution_version = sa.Column(sa.Integer, nullable=False)
    resolution_description = sa.Column(sa.Text, nullable=False)
    resolved_by = sa.Column(sa.UUID, sa.ForeignKey("staff_accounts.user_id"), nullable=False)
    resolving_officer_id = sa.Column(sa.UUID, sa.ForeignKey("officers.officer_id"))
    resolved_at = sa.Column(sa.DateTime(timezone=True), nullable=False)
    category_id = sa.Column(sa.String(4), sa.ForeignKey("categories.category_id"))
    department_id = sa.Column(sa.String(4), sa.ForeignKey("departments.department_id"))
    verification_status = sa.Column(sa.String(16), server_default="pending", nullable=False)
    verified_by = sa.Column(sa.UUID, sa.ForeignKey("staff_accounts.user_id"))
    verified_at = sa.Column(sa.DateTime(timezone=True))
    rejected_by = sa.Column(sa.UUID, sa.ForeignKey("staff_accounts.user_id"))
    rejected_at = sa.Column(sa.DateTime(timezone=True))
    rejection_reason = sa.Column(sa.Text)
    sanitized_problem = sa.Column(sa.Text)
    sanitized_resolution = sa.Column(sa.Text)
    privacy_approved_by = sa.Column(sa.UUID, sa.ForeignKey("staff_accounts.user_id"))
    privacy_approved_at = sa.Column(sa.DateTime(timezone=True))
    invalidated_at = sa.Column(sa.DateTime(timezone=True))
    created_at = sa.Column(sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)
    updated_at = sa.Column(sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now(), nullable=False)
