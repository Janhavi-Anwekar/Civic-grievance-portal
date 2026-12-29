"""Isolated synthetic reference dataset. No genuine complaint or RAG triggers."""
from alembic import op
import sqlalchemy as sa

revision = "0011_demo_history"
down_revision = "0010_rag_outbox"


def upgrade():
    op.create_table(
        "demo_grievance_history",
        sa.Column("grievance_id", sa.String(16), primary_key=True),
        sa.Column("data_origin", sa.String(24), nullable=False),
        sa.Column("category_id", sa.String(4), sa.ForeignKey("categories.category_id"), nullable=False),
        sa.Column("department_id", sa.String(4), sa.ForeignKey("departments.department_id"), nullable=False),
        sa.Column("complaint_text", sa.Text, nullable=False),
        sa.Column("sanitized_problem", sa.Text, nullable=False),
        sa.Column("broad_location_taluka", sa.String(100), nullable=False),
        sa.Column("broad_location_locality", sa.String(150), nullable=False),
        sa.Column("submission_date", sa.Date, nullable=False),
        sa.Column("resolution_date", sa.Date),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("resolution_text", sa.Text),
        sa.Column("citizen_feedback", sa.String(32)),
        sa.Column("priority", sa.String(12), nullable=False),
        sa.Column("sla_days", sa.Integer, nullable=False),
        sa.Column("sensitive", sa.Boolean, nullable=False),
        sa.Column("identity_hiding", sa.Boolean, nullable=False),
        sa.Column("resolution_actor", sa.String(24), nullable=False),
        sa.Column("ai_auto_closed", sa.Boolean, nullable=False),
        sa.Column("classification", sa.String(20), nullable=False),
        sa.Column("imported_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("data_origin = 'SYNTHETIC_DEMO' AND NOT sensitive AND NOT identity_hiding", name="ck_demo_privacy"),
        sa.CheckConstraint("status IN ('Submitted','In Progress','Resolved','Closed')", name="ck_demo_status"),
        sa.CheckConstraint("classification IN ('submitted','ongoing','strong','caution','unsuccessful','ai_demo')", name="ck_demo_class"),
        sa.CheckConstraint("sla_days > 0 AND resolution_date >= submission_date", name="ck_demo_dates"),
    )
    op.create_index("ix_demo_route", "demo_grievance_history", ["department_id", "category_id", "status"])


def downgrade():
    op.drop_table("demo_grievance_history")
