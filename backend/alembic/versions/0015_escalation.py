"""Service deadlines, departmental ranks and one-time escalation events."""
from alembic import op

revision = "0015_escalation"
down_revision = "0014_hotspots"


def upgrade():
    op.execute("""
    ALTER TABLE officers ADD COLUMN escalation_level smallint NOT NULL DEFAULT 0
        CHECK (escalation_level BETWEEN 0 AND 2);
    ALTER TABLE complaints
        ADD COLUMN escalation_level smallint NOT NULL DEFAULT 0 CHECK (escalation_level BETWEEN 0 AND 2),
        ADD COLUMN service_due_at timestamptz,
        ADD COLUMN needs_intervention boolean NOT NULL DEFAULT false;
    UPDATE complaints c SET service_due_at = c.created_at + make_interval(days =>
        coalesce((SELECT sla_days FROM categories WHERE category_id=c.category_id), 7));
    CREATE INDEX ix_service_due ON complaints(service_due_at)
        WHERE NOT needs_intervention AND status NOT IN ('resolved','closed','rejected');
    CREATE TABLE escalation_events (
        id bigserial PRIMARY KEY,
        complaint_id varchar(32) NOT NULL REFERENCES complaints(complaint_id),
        trigger_key varchar(100) NOT NULL,
        cause varchar(20) NOT NULL CHECK (cause IN ('deadline','dispute','assignment','reopen')),
        reason varchar(600),
        previous_level smallint NOT NULL,
        level smallint NOT NULL,
        previous_owner uuid REFERENCES officers(officer_id),
        owner uuid REFERENCES officers(officer_id),
        previous_due timestamptz,
        next_due timestamptz,
        intervention boolean NOT NULL,
        occurred_at timestamptz NOT NULL,
        UNIQUE(complaint_id, trigger_key)
    );
    """)


def downgrade():
    op.execute("""
    DROP TABLE escalation_events;
    DROP INDEX ix_service_due;
    ALTER TABLE complaints DROP COLUMN service_due_at, DROP COLUMN escalation_level, DROP COLUMN needs_intervention;
    ALTER TABLE officers DROP COLUMN escalation_level;
    """)
