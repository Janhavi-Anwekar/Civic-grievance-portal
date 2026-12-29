from sqlalchemy import Boolean, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from db.base import Base


class Department(Base):
    __tablename__ = "departments"

    department_id: Mapped[str] = mapped_column(String(4), primary_key=True)
    department_name: Mapped[str] = mapped_column(Text, nullable=False)
    service_scope: Mapped[str] = mapped_column(Text, nullable=False)
    jurisdiction_type: Mapped[str] = mapped_column(Text, nullable=False)
    jurisdiction_mapping: Mapped[str] = mapped_column(Text, nullable=False)
    contact_email_demo: Mapped[str] = mapped_column(Text, nullable=False)
    contact_channel: Mapped[str] = mapped_column(Text, nullable=False)
    mock_webhook_id: Mapped[str] = mapped_column(Text, nullable=False)
    is_real_contact: Mapped[bool] = mapped_column(Boolean, nullable=False)
    notes: Mapped[str] = mapped_column(Text, nullable=False)
