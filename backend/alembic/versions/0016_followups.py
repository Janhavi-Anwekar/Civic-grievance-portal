"""Citizen condition checks, in-app reminders and human attention flags."""
from alembic import op

revision = "0016_followups"
down_revision = "0015_escalation"


def upgrade():
    op.execute("""
        CREATE TABLE citizen_followups (
          id BIGSERIAL PRIMARY KEY,
          complaint_id VARCHAR(32) NOT NULL REFERENCES complaints(complaint_id) ON DELETE CASCADE,
          requested_at TIMESTAMPTZ NOT NULL,
          due_at TIMESTAMPTZ NOT NULL,
          urgent BOOLEAN NOT NULL,
          reminded_at TIMESTAMPTZ,
          flagged_at TIMESTAMPTZ,
          answer VARCHAR(16) CHECK(answer IN ('persists','improved','fixed')),
          answered_at TIMESTAMPTZ,
          ended_at TIMESTAMPTZ
        );
        CREATE UNIQUE INDEX uq_followup_active ON citizen_followups(complaint_id) WHERE ended_at IS NULL;
        CREATE INDEX ix_followup_due ON citizen_followups(due_at)
          WHERE ended_at IS NULL AND answer IS NULL AND reminded_at IS NULL;
    """)


def downgrade():
    op.drop_table("citizen_followups")
