from datetime import datetime, timezone
import uuid
from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from db.base import Base


class Complaint(Base):
    __tablename__ = "complaints"

    complaint_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.user_id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str | None] = mapped_column(String(120), nullable=True)
    subcategory: Mapped[str | None] = mapped_column(String(120), nullable=True)
    department_id: Mapped[str | None] = mapped_column(
        String(64), nullable=True, index=True
    )
    official_department_id: Mapped[str | None] = mapped_column(String(4), nullable=True)
    location_address: Mapped[str] = mapped_column(String(200), nullable=False)
    location_city: Mapped[str] = mapped_column(String(100), nullable=False)
    location_area: Mapped[str] = mapped_column(String(100), nullable=False)
    location_ward: Mapped[str | None] = mapped_column(String(50), nullable=True)
    duration: Mapped[str] = mapped_column(String(100), nullable=False)
    affected_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    input_language: Mapped[str] = mapped_column(
        String(5), nullable=False, default="en"
    )
    input_method: Mapped[str] = mapped_column(
        String(16), nullable=False, server_default="text", default="text"
    )
    idempotency_key: Mapped[str | None] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="submitted"
    )
    officer_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    user = relationship("User", back_populates="complaints")
