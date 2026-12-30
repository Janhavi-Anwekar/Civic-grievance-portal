"""Append-only grouping decisions and membership. No changes to complaint rows."""
from alembic import op

revision = "0017_incidents"
down_revision = "0016_followups"


def upgrade():
    op.execute("""
    CREATE TABLE incident_members (
        complaint_id varchar(32) PRIMARY KEY REFERENCES complaints(complaint_id) ON DELETE CASCADE,
        incident_id uuid NOT NULL,
        latitude double precision, longitude double precision,
        CHECK (latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180),
        CHECK ((latitude IS NULL) = (longitude IS NULL)),
        occurred_at timestamptz, approximate boolean NOT NULL, asset varchar(48), vector real[],
        state text NOT NULL CHECK (state IN
            ('pending','separate','automatic','review','linked','dismissed','separated','excluded')),
        candidate uuid, evidence jsonb NOT NULL, revision integer NOT NULL
    );
    CREATE INDEX ix_incident_group ON incident_members(incident_id);
    CREATE INDEX ix_incident_pending ON incident_members(state) WHERE state='pending';
    CREATE TABLE incident_decisions (
        id bigserial PRIMARY KEY,
        complaint_id varchar(32) NOT NULL REFERENCES incident_members(complaint_id) ON DELETE CASCADE,
        previous_id uuid, incident_id uuid NOT NULL, candidate uuid,
        action text NOT NULL, evidence jsonb NOT NULL,
        actor uuid REFERENCES staff_accounts(user_id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX ix_incident_history ON incident_decisions(complaint_id,id);
    """)


def downgrade():
    op.drop_table("incident_decisions")
    op.drop_table("incident_members")
