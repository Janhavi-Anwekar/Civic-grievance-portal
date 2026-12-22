"""Enforce unique case-insensitive email for registered accounts

Revision ID: 0003_unique_registered_email
Revises: 0002_auth_otp_rbac_sessions
Create Date: 2026-12-21
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "0003_unique_registered_email"
down_revision: Union[str, None] = "0002_auth_otp_rbac_sessions"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Normalize existing non-null emails
    op.execute(
        """
        UPDATE users
        SET email = lower(trim(email))
        WHERE email IS NOT NULL
        """
    )

    # Clear duplicate email on newer registered rows (keep earliest account's email)
    op.execute(
        """
        WITH ranked AS (
            SELECT
                user_id,
                ROW_NUMBER() OVER (
                    PARTITION BY lower(email)
                    ORDER BY is_mobile_verified DESC, created_at ASC, user_id ASC
                ) AS rn
            FROM users
            WHERE is_registered_account = true AND email IS NOT NULL
        )
        UPDATE users
        SET email = NULL
        WHERE user_id IN (SELECT user_id FROM ranked WHERE rn > 1)
        """
    )

    op.create_index(
        "uq_users_registered_email",
        "users",
        [sa.text("lower(email)")],
        unique=True,
        postgresql_where=sa.text("is_registered_account = true AND email IS NOT NULL"),
    )


def downgrade() -> None:
    op.drop_index("uq_users_registered_email", table_name="users")
