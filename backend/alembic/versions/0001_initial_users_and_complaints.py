"""Initial users and complaints tables

Revision ID: 0001_initial_users_complaints
Revises:
Create Date: 2026-12-21
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_users_complaints"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("mobile_number", sa.String(length=15), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.Column("address", sa.String(length=300), nullable=False),
        sa.Column(
            "preferred_language",
            sa.String(length=5),
            server_default="en",
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("user_id"),
    )
    op.create_index("ix_users_mobile_number", "users", ["mobile_number"], unique=False)

    op.create_table(
        "complaints",
        sa.Column("complaint_id", sa.String(length=32), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=True),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("category", sa.String(length=120), nullable=True),
        sa.Column("location_address", sa.String(length=200), nullable=False),
        sa.Column("location_city", sa.String(length=100), nullable=False),
        sa.Column("location_area", sa.String(length=100), nullable=False),
        sa.Column("location_ward", sa.String(length=50), nullable=True),
        sa.Column("duration", sa.String(length=100), nullable=False),
        sa.Column("affected_count", sa.Integer(), nullable=True),
        sa.Column(
            "input_language",
            sa.String(length=5),
            server_default="en",
            nullable=False,
        ),
        sa.Column(
            "status",
            sa.String(length=32),
            server_default="submitted",
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.user_id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("complaint_id"),
    )
    op.create_index("ix_complaints_user_id", "complaints", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_complaints_user_id", table_name="complaints")
    op.drop_table("complaints")
    op.drop_index("ix_users_mobile_number", table_name="users")
    op.drop_table("users")
