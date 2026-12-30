"""Required departmental work and accountable hand-offs."""
from alembic import op

revision = "0013_case_tasks"
down_revision = "0012_history_delivery"


def upgrade():
    op.execute("""
    CREATE TABLE complaint_tasks (
        id serial PRIMARY KEY,
        complaint_id varchar(32) NOT NULL REFERENCES complaints(complaint_id),
        title varchar(240) NOT NULL,
        department varchar(4) NOT NULL REFERENCES departments(department_id),
        owner uuid NOT NULL REFERENCES officers(officer_id),
        deadline timestamptz NOT NULL,
        status text NOT NULL DEFAULT 'ready' CHECK(status IN ('ready','in_progress','completed')),
        escalated boolean NOT NULL DEFAULT false,
        revision integer NOT NULL DEFAULT 1,
        UNIQUE (id, complaint_id)
    );
    CREATE INDEX task_case ON complaint_tasks(complaint_id);
    CREATE INDEX task_owner ON complaint_tasks(owner);
    CREATE TABLE task_dependencies (
        complaint_id varchar(32) NOT NULL,
        task_id integer NOT NULL,
        prerequisite integer NOT NULL CHECK(prerequisite < task_id),
        PRIMARY KEY(task_id, prerequisite),
        FOREIGN KEY(task_id, complaint_id) REFERENCES complaint_tasks(id, complaint_id),
        FOREIGN KEY(prerequisite, complaint_id) REFERENCES complaint_tasks(id, complaint_id)
    );
    CREATE TABLE task_events (
        id serial PRIMARY KEY,
        task_id integer NOT NULL REFERENCES complaint_tasks(id),
        actor varchar(32) NOT NULL REFERENCES staff_accounts(employee_id),
        action text NOT NULL,
        department varchar(4) NOT NULL REFERENCES departments(department_id),
        employee varchar(32) NOT NULL REFERENCES staff_accounts(employee_id),
        note varchar(500) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX task_timeline ON task_events(task_id, id);
    """)


def downgrade():
    op.execute("DROP TABLE task_events, task_dependencies, complaint_tasks")
