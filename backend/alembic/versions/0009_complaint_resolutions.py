"""Record independent reviews without deriving approvals from existing complaints."""

from alembic import op
import sqlalchemy as sa

revision = "0009_complaint_resolutions"
down_revision = "0008_categories"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "complaint_resolutions",
        sa.Column("resolution_id", sa.UUID, primary_key=True),
        sa.Column("complaint_id", sa.String(32), sa.ForeignKey("complaints.complaint_id"), nullable=False),
        sa.Column("resolution_version", sa.Integer, nullable=False),
        sa.Column("resolution_description", sa.Text, nullable=False),
        sa.Column("resolved_by", sa.UUID, sa.ForeignKey("staff_accounts.user_id"), nullable=False),
        sa.Column("resolving_officer_id", sa.UUID, sa.ForeignKey("officers.officer_id")),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("category_id", sa.String(4), sa.ForeignKey("categories.category_id")),
        sa.Column("department_id", sa.String(4), sa.ForeignKey("departments.department_id")),
        sa.Column("verification_status", sa.String(16), server_default="pending", nullable=False),
        sa.Column("verified_by", sa.UUID, sa.ForeignKey("staff_accounts.user_id")),
        sa.Column("verified_at", sa.DateTime(timezone=True)),
        sa.Column("rejected_by", sa.UUID, sa.ForeignKey("staff_accounts.user_id")),
        sa.Column("rejected_at", sa.DateTime(timezone=True)),
        sa.Column("rejection_reason", sa.Text),
        sa.Column("sanitized_problem", sa.Text),
        sa.Column("sanitized_resolution", sa.Text),
        sa.Column("privacy_approved_by", sa.UUID, sa.ForeignKey("staff_accounts.user_id")),
        sa.Column("privacy_approved_at", sa.DateTime(timezone=True)),
        sa.Column("invalidated_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("complaint_id", "resolution_version", name="uq_resolution_version"),
        sa.CheckConstraint("resolution_version > 0 AND btrim(resolution_description) <> ''", name="ck_resolution_content"),
        sa.CheckConstraint("verification_status IN ('pending','verified','rejected','invalidated')", name="ck_resolution_state"),
        sa.CheckConstraint("(verification_status = 'invalidated') = (invalidated_at IS NOT NULL)", name="ck_resolution_invalidated"),
        sa.CheckConstraint("verification_status <> 'verified' OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)", name="ck_resolution_verified"),
        sa.CheckConstraint("verification_status <> 'rejected' OR (rejected_by IS NOT NULL AND rejected_at IS NOT NULL AND coalesce(btrim(rejection_reason),'') <> '')", name="ck_resolution_rejection"),
        sa.CheckConstraint("resolved_by <> verified_by AND resolved_by <> rejected_by AND resolved_by <> privacy_approved_by", name="ck_resolution_independent"),
        sa.CheckConstraint("privacy_approved_at IS NULL OR (verified_at IS NOT NULL AND privacy_approved_by IS NOT NULL AND sanitized_problem IS NOT NULL AND sanitized_resolution IS NOT NULL)", name="ck_resolution_privacy"),
    )
    op.create_index("ix_resolution_review", "complaint_resolutions", ["verification_status", "resolved_at"])


def downgrade():
    op.drop_table("complaint_resolutions")
