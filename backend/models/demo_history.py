import sqlalchemy as sa

from db.base import Base


class DemoHistory(Base):
    __tablename__ = "demo_grievance_history"
    __table_args__ = (
        sa.CheckConstraint("data_origin = 'SYNTHETIC_DEMO' AND NOT sensitive AND NOT identity_hiding", name="ck_demo_privacy"),
        sa.CheckConstraint("status IN ('Submitted','In Progress','Resolved','Closed')", name="ck_demo_status"),
        sa.CheckConstraint("classification IN ('submitted','ongoing','strong','caution','unsuccessful','ai_demo')", name="ck_demo_class"),
        sa.CheckConstraint("sla_days > 0 AND resolution_date >= submission_date", name="ck_demo_dates"),
        sa.Index("ix_demo_route", "department_id", "category_id", "status"),
    )

    grievance_id = sa.Column(sa.String(16), primary_key=True)
    data_origin = sa.Column(sa.String(24), nullable=False)
    category_id = sa.Column(sa.String(4), sa.ForeignKey("categories.category_id"), nullable=False)
    department_id = sa.Column(sa.String(4), sa.ForeignKey("departments.department_id"), nullable=False)
    complaint_text = sa.Column(sa.Text, nullable=False)
    sanitized_problem = sa.Column(sa.Text, nullable=False)
    broad_location_taluka = sa.Column(sa.String(100), nullable=False)
    broad_location_locality = sa.Column(sa.String(150), nullable=False)
    submission_date = sa.Column(sa.Date, nullable=False)
    resolution_date = sa.Column(sa.Date)
    status = sa.Column(sa.String(20), nullable=False)
    resolution_text = sa.Column(sa.Text)
    citizen_feedback = sa.Column(sa.String(32))
    priority = sa.Column(sa.String(12), nullable=False)
    sla_days = sa.Column(sa.Integer, nullable=False)
    sensitive = sa.Column(sa.Boolean, nullable=False)
    identity_hiding = sa.Column(sa.Boolean, nullable=False)
    resolution_actor = sa.Column(sa.String(24), nullable=False)
    ai_auto_closed = sa.Column(sa.Boolean, nullable=False)
    classification = sa.Column(sa.String(20), nullable=False)
    imported_at = sa.Column(sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)
