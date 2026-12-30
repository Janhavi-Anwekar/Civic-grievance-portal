import sqlalchemy as sa
from db.base import Base


class Staff(Base):
    __tablename__ = "staff_accounts"
    user_id = sa.Column(sa.UUID, sa.ForeignKey("users.user_id"), primary_key=True)
    employee_id = sa.Column(sa.String(32), unique=True, nullable=False)
    activation_hash = sa.Column(sa.String(64), unique=True)
    activation_until = sa.Column(sa.DateTime(timezone=True))
    mfa_secret = sa.Column(sa.Text)
    last_counter = sa.Column(sa.BigInteger)


class Officer(Base):
    __tablename__ = "officers"
    escalation_level = sa.Column(sa.SmallInteger, nullable=False, server_default="0")
    officer_id = sa.Column(sa.UUID, primary_key=True)
    user_id = sa.Column(sa.UUID, sa.ForeignKey("staff_accounts.user_id"), nullable=False, unique=True)
    department_id = sa.Column(sa.String(4), sa.ForeignKey("departments.department_id"), nullable=False, index=True)
    account = sa.orm.relationship("Staff")
    designation = sa.Column(sa.String(120))
    jurisdiction = sa.Column(sa.String(160))
    joining_date = sa.Column(sa.Date, server_default=sa.func.current_date())
    created_by = sa.Column(sa.UUID, sa.ForeignKey("users.user_id"))
    created_at = sa.Column(sa.DateTime(timezone=True), server_default=sa.func.now())
    updated_at = sa.Column(sa.DateTime(timezone=True), server_default=sa.func.now())


class Activity(Base):
    __tablename__ = "activity_logs"
    id = sa.Column(sa.BigInteger, primary_key=True)
    employee_id = sa.Column(sa.String(32), nullable=False, index=True)
    complaint_id = sa.Column(sa.String(32))
    action = sa.Column(sa.String(64), nullable=False)
    previous = sa.Column(sa.String(160))
    current = sa.Column(sa.String(160))
    created_at = sa.Column(sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)


class Evidence(Base):
    __tablename__ = "resolution_evidence"
    id = sa.Column(sa.BigInteger, primary_key=True)
    complaint_id = sa.Column(sa.String(32), sa.ForeignKey("complaints.complaint_id"), nullable=False)
    employee_id = sa.Column(sa.String(32), nullable=False)
    mime = sa.Column(sa.String(20))
    data = sa.orm.deferred(sa.Column(sa.LargeBinary))
    created_at = sa.Column(sa.DateTime(timezone=True), server_default=sa.func.now())
