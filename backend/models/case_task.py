import sqlalchemy as sa
from db.base import Base


class Task(Base):
    __tablename__ = "complaint_tasks"
    id = sa.Column(sa.Integer, primary_key=True)
    complaint_id = sa.Column(sa.String(32), sa.ForeignKey("complaints.complaint_id"), nullable=False)
    title = sa.Column(sa.String(240), nullable=False)
    department = sa.Column(sa.String(4), sa.ForeignKey("departments.department_id"), nullable=False)
    owner = sa.Column(sa.UUID, sa.ForeignKey("officers.officer_id"), nullable=False)
    deadline = sa.Column(sa.DateTime(timezone=True), nullable=False)
    status = sa.Column(sa.Text, nullable=False, server_default="ready")
    escalated = sa.Column(sa.Boolean, nullable=False, server_default=sa.false())
    revision = sa.Column(sa.Integer, nullable=False, server_default="1")
    __table_args__ = (sa.Index("task_case", "complaint_id"), sa.Index("task_owner", "owner"),
                      sa.UniqueConstraint("id", "complaint_id"),
                      sa.CheckConstraint("status IN ('ready','in_progress','completed')"))


class Dependency(Base):
    __tablename__ = "task_dependencies"
    complaint_id = sa.Column(sa.String(32), nullable=False)
    task_id = sa.Column(sa.Integer, primary_key=True)
    prerequisite = sa.Column(sa.Integer, primary_key=True)
    __table_args__ = (
        sa.CheckConstraint("prerequisite < task_id"),
        sa.ForeignKeyConstraint(["task_id", "complaint_id"], ["complaint_tasks.id", "complaint_tasks.complaint_id"]),
        sa.ForeignKeyConstraint(["prerequisite", "complaint_id"], ["complaint_tasks.id", "complaint_tasks.complaint_id"]),
    )


class TaskEvent(Base):
    __tablename__ = "task_events"
    id = sa.Column(sa.Integer, primary_key=True)
    task_id = sa.Column(sa.Integer, sa.ForeignKey("complaint_tasks.id"), nullable=False)
    actor = sa.Column(sa.String(32), sa.ForeignKey("staff_accounts.employee_id"), nullable=False)
    action = sa.Column(sa.Text, nullable=False)
    department = sa.Column(sa.String(4), sa.ForeignKey("departments.department_id"), nullable=False)
    employee = sa.Column(sa.String(32), sa.ForeignKey("staff_accounts.employee_id"), nullable=False)
    note = sa.Column(sa.String(500), nullable=False)
    created_at = sa.Column(sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now())
    __table_args__ = (sa.Index("task_timeline", "task_id", "id"),)
