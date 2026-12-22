"""Add pending complaint submissions table and extra complaint tracking fields

Revision ID: 0004_pending_submissions
Revises: 0003_unique_registered_email
Create Date: 2026-12-21
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0004_pending_submissions"
down_revision: Union[str, None] = "0003_unique_registered_email"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "complaints",
        sa.Column("subcategory", sa.String(length=120), nullable=True),
    )
    op.add_column(
        "complaints",
        sa.Column(
            "input_method",
            sa.String(length=16),
            server_default="text",
            nullable=False,
        ),
    )
    op.add_column(
        "complaints",
        sa.Column("idempotency_key", sa.String(length=64), nullable=True),
    )
    op.create_index(
        "uq_complaints_user_idempotency",
        "complaints",
        ["user_id", "idempotency_key"],
        unique=True,
        postgresql_where=sa.text("idempotency_key IS NOT NULL"),
    )

    op.create_table(
        "pending_complaint_submissions",
        sa.Column(
            "submission_token",
            postgresql.UUID(as_uuid=True),
            nullable=False,
        ),
        sa.Column("mobile_number", sa.String(length=20), nullable=False),
        sa.Column("idempotency_key", sa.String(length=64), nullable=False),
        sa.Column(
            "payload_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
        ),
        sa.Column(
            "otp_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("otp_verifications.otp_id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_complaint_id", sa.String(length=32), nullable=True),
        sa.Column(
            "completed_user_id",
            postgresql.UUID(as_uuid=True),
            nullable=True,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("submission_token"),
    )
    op.create_index(
        "ix_pending_complaint_submissions_mobile_number",
        "pending_complaint_submissions",
        ["mobile_number"],
    )
    op.create_index(
        "uq_pending_submissions_mobile_idempotency",
        "pending_complaint_submissions",
        ["mobile_number", "idempotency_key"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index(
        "uq_pending_submissions_mobile_idempotency",
        table_name="pending_complaint_submissions",
    )
    op.drop_index(
        "ix_pending_complaint_submissions_mobile_number",
        table_name="pending_complaint_submissions",
    )
    op.drop_table("pending_complaint_submissions")
    op.drop_index("uq_complaints_user_idempotency", table_name="complaints")
    op.drop_column("complaints", "idempotency_key")
    op.drop_column("complaints", "input_method")
    op.drop_column("complaints", "subcategory")
