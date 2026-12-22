from datetime import datetime, timezone
import uuid
from sqlalchemy import Boolean, DateTime, Index, String, func, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from db.base import Base


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        Index(
            "uq_users_registered_mobile",
            "mobile_number",
            unique=True,
            postgresql_where=text("is_registered_account = true"),
        ),
        Index(
            "uq_users_registered_email",
            text("lower(email)"),
            unique=True,
            postgresql_where=text("is_registered_account = true AND email IS NOT NULL"),
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    mobile_number: Mapped[str] = mapped_column(String(15), nullable=False, index=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    address: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    preferred_language: Mapped[str] = mapped_column(
        String(5), nullable=False, default="en"
    )
    role: Mapped[str] = mapped_column(
        String(20), nullable=False, default="citizen", server_default="citizen"
    )
    department_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    is_registered_account: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    is_mobile_verified: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("true")
    )
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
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

    complaints = relationship("Complaint", back_populates="user")
    otp_verifications = relationship("OtpVerification", back_populates="user")
    sessions = relationship("AuthSession", back_populates="user")
