import sqlalchemy as sa
from db.base import Base


class Category(Base):
    __tablename__ = "categories"
    __table_args__ = (
        sa.CheckConstraint("sla_days > 0", name="ck_categories_positive_sla"),
        sa.CheckConstraint("default_priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')",
                           name="ck_categories_priority"),
    )

    category_id = sa.Column(sa.String(4), primary_key=True)
    category = sa.Column(sa.String(120), nullable=False)
    subcategory = sa.Column(sa.String(120), nullable=False)
    responsible_department_id = sa.Column(
        sa.String(4), sa.ForeignKey("departments.department_id", ondelete="RESTRICT"), nullable=False
    )
    responsible_department = sa.Column(sa.String(120), nullable=False)
    default_assignee = sa.Column(sa.String(150), nullable=False)
    sla_days = sa.Column(sa.Integer, nullable=False)
    sensitive = sa.Column(sa.Boolean, nullable=False)
    identity_hiding = sa.Column(sa.Boolean, nullable=False)
    default_priority = sa.Column(sa.String(10), nullable=False)
    auto_resolution_allowed = sa.Column(sa.Boolean, nullable=False)
    policy_note = sa.Column(sa.Text, nullable=False)
