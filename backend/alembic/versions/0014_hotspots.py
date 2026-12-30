"""Separate staff review records. No complaint or RAG data backfill."""
from alembic import op

revision = "0014_hotspots"
down_revision = "0013_case_tasks"


def upgrade():
    op.execute("""
        CREATE TABLE hotspot_reviews (
            fingerprint varchar(64) PRIMARY KEY,
            complaint_id varchar(32) NOT NULL REFERENCES complaints(complaint_id),
            finding jsonb NOT NULL,
            decision varchar(16) CHECK(decision IN ('inspect','dismiss')),
            reviewed_by uuid REFERENCES staff_accounts(user_id),
            reviewed_at timestamptz,
            created_at timestamptz NOT NULL DEFAULT now(),
            CHECK ((decision IS NULL) = (reviewed_by IS NULL)
                AND (decision IS NULL) = (reviewed_at IS NULL))
        );
        CREATE INDEX ix_hotspot_case ON hotspot_reviews(complaint_id);
    """)


def downgrade():
    op.drop_table("hotspot_reviews")
