"""Staff identities, department officers, case ownership and audit history."""
from alembic import op
import sqlalchemy as sa

revision = "0007_staff"
down_revision = "0006_department_directory"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("CREATE SEQUENCE staff_number")
    op.create_table(
        "staff_accounts",
        sa.Column("user_id", sa.UUID, sa.ForeignKey("users.user_id"), primary_key=True),
        sa.Column("employee_id", sa.String(32), unique=True, nullable=False),
        sa.Column("activation_hash", sa.String(64), unique=True),
        sa.Column("activation_until", sa.DateTime(timezone=True)),
        sa.Column("mfa_secret", sa.Text),
        sa.Column("last_counter", sa.BigInteger),
    )
    op.create_table(
        "officers",
        sa.Column("officer_id", sa.UUID, primary_key=True),
        sa.Column("user_id", sa.UUID, sa.ForeignKey("staff_accounts.user_id"), nullable=False, unique=True),
        sa.Column("department_id", sa.String(4), sa.ForeignKey("departments.department_id"), nullable=False, index=True),
        sa.Column("designation", sa.String(120)),
        sa.Column("jurisdiction", sa.String(160)),
        sa.Column("joining_date", sa.Date, server_default=sa.func.current_date()),
        sa.Column("created_by", sa.UUID, sa.ForeignKey("users.user_id")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_table(
        "activity_logs",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("employee_id", sa.String(32), nullable=False, index=True),
        sa.Column("complaint_id", sa.String(32)),
        sa.Column("action", sa.String(64), nullable=False),
        sa.Column("previous", sa.String(160)),
        sa.Column("current", sa.String(160)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_table(
        "resolution_evidence",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("complaint_id", sa.String(32), sa.ForeignKey("complaints.complaint_id"), nullable=False),
        sa.Column("employee_id", sa.String(32), nullable=False),
        sa.Column("mime", sa.String(20)),
        sa.Column("data", sa.LargeBinary),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.add_column("complaints", sa.Column("assigned_officer_id", sa.UUID, sa.ForeignKey("officers.officer_id")))
    op.add_column("complaints", sa.Column("assigned_at", sa.DateTime(timezone=True)))
    op.add_column("complaints", sa.Column("resolved_at", sa.DateTime(timezone=True)))
    op.add_column("complaints", sa.Column("transfer_requested", sa.Boolean, server_default=sa.false(), nullable=False))


def downgrade():
    op.drop_column("complaints", "assigned_officer_id")
    op.drop_column("complaints", "assigned_at")
    op.drop_column("complaints", "resolved_at")
    op.drop_column("complaints", "transfer_requested")
    op.drop_table("resolution_evidence")
    op.drop_table("activity_logs")
    op.drop_table("officers")
    op.drop_table("staff_accounts")
    op.execute("DROP SEQUENCE staff_number")
