"""Durable RAG snapshots and invalidations. PostgreSQL only."""
from alembic import op

revision = "0010_rag_outbox"
down_revision = "0009_complaint_resolutions"


def upgrade():
    op.execute("""
    SET LOCAL lock_timeout = '5s';
    CREATE TABLE rag_documents (
        complaint_id varchar(32) PRIMARY KEY,
        document_id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
        version bigint NOT NULL DEFAULT 0 CHECK(version >= 0),
        published boolean NOT NULL DEFAULT false,
        dirty boolean NOT NULL DEFAULT true
    );
    CREATE INDEX rag_dirty ON rag_documents(complaint_id) WHERE dirty;
    CREATE TABLE rag_outbox (
        event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        document_id uuid NOT NULL REFERENCES rag_documents(document_id),
        document_version bigint NOT NULL CHECK(document_version > 0),
        operation text NOT NULL CHECK(operation IN ('upsert','delete')),
        fields jsonb NOT NULL DEFAULT '{}',
        state text NOT NULL DEFAULT 'pending' CHECK(state IN
            ('pending','processing','retry','delivered','failed','stale','superseded')),
        attempts integer NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now(),
        due_at timestamptz NOT NULL DEFAULT now(),
        attempted_at timestamptz, delivered_at timestamptz,
        last_error text, error_at timestamptz,
        UNIQUE(document_id,document_version),
        CHECK(operation <> 'delete' OR fields = '{}'::jsonb)
    );
    CREATE INDEX rag_due ON rag_outbox(due_at, created_at)
        WHERE state IN ('pending','retry','processing');

    -- Revoke previously queued content immediately, even for SQL maintenance
    -- outside the application. Re-approval always uses a higher version.
    CREATE FUNCTION rag_touch(cid text) RETURNS void LANGUAGE plpgsql AS $$
    DECLARE d rag_documents;
    BEGIN
        INSERT INTO rag_documents(complaint_id) VALUES(cid)
        ON CONFLICT(complaint_id) DO UPDATE SET dirty=true,
            version=rag_documents.version + CASE WHEN rag_documents.published THEN 1 ELSE 0 END,
            published=false
        RETURNING * INTO d;
        IF d.version > 0 THEN
            INSERT INTO rag_outbox(document_id,document_version,operation)
            VALUES(d.document_id,d.version,'delete')
            ON CONFLICT(document_id,document_version) DO NOTHING;
        END IF;
    END $$;

    CREATE FUNCTION rag_changed() RETURNS trigger LANGUAGE plpgsql AS $$
    DECLARE cid text;
    BEGIN
        IF TG_OP = 'UPDATE' AND (to_jsonb(OLD) - 'updated_at') = (to_jsonb(NEW) - 'updated_at') THEN
            RETURN NULL;
        END IF;
        IF TG_TABLE_NAME = 'categories' OR TG_TABLE_NAME = 'departments' THEN
            FOR cid IN SELECT c.complaint_id FROM complaints c
                WHERE (CASE WHEN TG_TABLE_NAME = 'categories'
                    THEN c.category_id = to_jsonb(NEW)->>'category_id'
                    ELSE c.official_department_id = to_jsonb(NEW)->>'department_id' END)
                AND EXISTS (SELECT 1 FROM complaint_resolutions r WHERE r.complaint_id=c.complaint_id)
                ORDER BY c.complaint_id
            LOOP PERFORM rag_touch(cid); END LOOP;
        ELSE
            PERFORM rag_touch(COALESCE(NEW.complaint_id,OLD.complaint_id));
        END IF;
        RETURN NULL;
    END $$;
    CREATE TRIGGER rag_case AFTER UPDATE OF status, resolved_at, transfer_requested,
        category_id, category, subcategory, department_id, official_department_id ON complaints
        FOR EACH ROW WHEN (OLD.status IN ('resolved','closed') OR NEW.status IN ('resolved','closed'))
        EXECUTE FUNCTION rag_changed();
    CREATE TRIGGER rag_review AFTER INSERT OR UPDATE OF verification_status, verified_by,
        verified_at, privacy_approved_at, privacy_approved_by, sanitized_problem,
        sanitized_resolution, invalidated_at OR DELETE ON complaint_resolutions
        FOR EACH ROW EXECUTE FUNCTION rag_changed();
    CREATE TRIGGER rag_category AFTER UPDATE OF sensitive, identity_hiding, category,
        subcategory, responsible_department_id, responsible_department ON categories
        FOR EACH ROW EXECUTE FUNCTION rag_changed();
    CREATE TRIGGER rag_department AFTER UPDATE OF department_name ON departments
        FOR EACH ROW EXECUTE FUNCTION rag_changed();

    CREATE FUNCTION rag_guard() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
        IF (OLD.complaint_id, OLD.resolution_version, OLD.resolution_description,
            OLD.resolved_by, OLD.resolved_at, OLD.category_id, OLD.department_id)
            IS DISTINCT FROM (NEW.complaint_id, NEW.resolution_version, NEW.resolution_description,
            NEW.resolved_by, NEW.resolved_at, NEW.category_id, NEW.department_id) THEN
            RAISE EXCEPTION 'Record corrections as a new resolution version';
        END IF;
        IF OLD.privacy_approved_at IS NOT NULL AND
            (OLD.sanitized_problem, OLD.sanitized_resolution, OLD.verified_at, OLD.verified_by,
             OLD.verification_status, OLD.privacy_approved_by)
            IS DISTINCT FROM
            (NEW.sanitized_problem, NEW.sanitized_resolution, NEW.verified_at, NEW.verified_by,
             NEW.verification_status, NEW.privacy_approved_by) THEN
            IF NEW.verification_status = 'verified' THEN
                NEW.privacy_approved_at := NULL;
            END IF;
        END IF;
        RETURN NEW;
    END $$;
    CREATE TRIGGER rag_material BEFORE UPDATE ON complaint_resolutions
        FOR EACH ROW EXECUTE FUNCTION rag_guard();

    INSERT INTO rag_documents(complaint_id) SELECT DISTINCT complaint_id FROM complaint_resolutions;
    """)


def downgrade():
    op.execute("""
    DROP TRIGGER rag_material ON complaint_resolutions;
    DROP TRIGGER rag_review ON complaint_resolutions;
    DROP TRIGGER rag_case ON complaints;
    DROP TRIGGER rag_category ON categories;
    DROP TRIGGER rag_department ON departments;
    DROP FUNCTION rag_guard(), rag_changed(), rag_touch(text);
    DROP TABLE rag_outbox, rag_documents;
    """)

