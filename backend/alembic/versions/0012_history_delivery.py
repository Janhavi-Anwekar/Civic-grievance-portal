"""Separate historical grants and delivery journal. No foreign key to mutable demo rows."""
from alembic import op

revision = "0012_history_delivery"
down_revision = "0011_demo_history"


def upgrade():
    op.execute("""
    CREATE TABLE historical_releases (
        release varchar(64) PRIMARY KEY,
        pin char(64) NOT NULL UNIQUE,
        manifest jsonb NOT NULL,
        phase text NOT NULL CHECK (phase IN ('staged','paused','active','draining','retired')),
        expires_at timestamptz NOT NULL,
        approved_by uuid NOT NULL REFERENCES staff_accounts(user_id),
        created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX historical_pointer ON historical_releases ((1))
        WHERE phase IN ('active','paused');
    CREATE TABLE historical_grants (
        id bigserial PRIMARY KEY,
        release varchar(64) NOT NULL REFERENCES historical_releases,
        actor uuid NOT NULL REFERENCES staff_accounts(user_id),
        ticket varchar(100) NOT NULL,
        action text NOT NULL,
        recorded_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL,
        evidence jsonb NOT NULL
    );
    CREATE TABLE historical_events (
        event_id uuid PRIMARY KEY,
        release varchar(64) NOT NULL REFERENCES historical_releases,
        grievance_id varchar(9) NOT NULL,
        document_version bigint NOT NULL CHECK (document_version BETWEEN 1 AND 9007199254740991),
        operation text NOT NULL CHECK (operation IN ('upsert','delete')),
        fingerprint char(64) NOT NULL,
        state text NOT NULL DEFAULT 'pending',
        attempts int NOT NULL DEFAULT 0,
        polls int NOT NULL DEFAULT 0,
        failures int NOT NULL DEFAULT 0,
        due_at timestamptz NOT NULL DEFAULT now(),
        started_at timestamptz,
        updated_at timestamptz NOT NULL DEFAULT now(),
        error text,
        UNIQUE(release, grievance_id, document_version)
    );
    CREATE INDEX historical_poll ON historical_events(release, state, due_at);
    """)


def downgrade():
    op.execute("DROP TABLE historical_events, historical_grants, historical_releases")
