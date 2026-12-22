"""Add auth, OTP verification, RBAC roles, and session tables

Revision ID: 0002_auth_otp_rbac_sessions
Revises: 0001_initial_users_complaints
Create Date: 2026-12-21
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0002_auth_otp_rbac_sessions"
down_revision: Union[str, None] = "0001_initial_users_complaints"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "role",
            sa.String(length=20),
            server_default="citizen",
            nullable=False,
        ),
    )
    op.add_column(
        "users",
        sa.Column("department_id", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column(
            "is_registered_account",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.add_column(
        "users",
        sa.Column(
            "is_mobile_verified",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.add_column(
        "users",
        sa.Column(
            "is_active",
            sa.Boolean(),
            server_default=sa.text("true"),
            nullable=False,
        ),
    )
    op.add_column(
        "users",
        sa.Column("password_hash", sa.String(length=255), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
    )
    op.create_index(
        "uq_users_registered_mobile",
        "users",
        ["mobile_number"],
        unique=True,
        postgresql_where=sa.text("is_registered_account = true"),
    )

    op.add_column(
        "complaints",
        sa.Column("department_id", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "complaints",
        sa.Column("officer_notes", sa.Text(), nullable=True),
    )
    op.add_column(
        "complaints",
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_complaints_department_id",
        "complaints",
        ["department_id"],
        unique=False,
    )

    op.create_table(
        "otp_verifications",
        sa.Column("otp_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("mobile_number", sa.String(length=15), nullable=False),
        sa.Column("purpose", sa.String(length=32), nullable=False),
        sa.Column("otp_hash", sa.String(length=128), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("attempt_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("max_attempts", sa.Integer(), server_default="5", nullable=False),
        sa.Column("resend_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("last_sent_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.user_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("otp_id"),
    )
    op.create_index(
        "ix_otp_verifications_mobile_number",
        "otp_verifications",
        ["mobile_number"],
        unique=False,
    )
    op.create_index(
        "ix_otp_verifications_user_id",
        "otp_verifications",
        ["user_id"],
        unique=False,
    )

    op.create_table(
        "auth_sessions",
        sa.Column("session_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("token_hash", sa.String(length=128), nullable=False),
        sa.Column("csrf_token", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.user_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("session_id"),
        sa.UniqueConstraint("token_hash"),
    )
    op.create_index(
        "ix_auth_sessions_user_id",
        "auth_sessions",
        ["user_id"],
        unique=False,
    )

    op.create_table(
        "auth_rate_limits",
        sa.Column("rate_key", sa.String(length=128), nullable=False),
        sa.Column("attempt_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("window_started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("rate_key"),
    )


def downgrade() -> None:
    op.drop_table("auth_rate_limits")
    op.drop_index("ix_auth_sessions_user_id", table_name="auth_sessions")
    op.drop_table("auth_sessions")
    op.drop_index("ix_otp_verifications_user_id", table_name="otp_verifications")
    op.drop_index(
        "ix_otp_verifications_mobile_number", table_name="otp_verifications"
    )
    op.drop_table("otp_verifications")

    op.drop_index("ix_complaints_department_id", table_name="complaints")
    op.drop_column("complaints", "updated_at")
    op.drop_column("complaints", "officer_notes")
    op.drop_column("complaints", "department_id")

    op.drop_index("uq_users_registered_mobile", table_name="users")
    op.drop_column("users", "updated_at")
    op.drop_column("users", "verified_at")
    op.drop_column("users", "password_hash")
    op.drop_column("users", "is_active")
    op.drop_column("users", "is_mobile_verified")
    op.drop_column("users", "is_registered_account")
    op.drop_column("users", "department_id")
    op.drop_column("users", "role")
