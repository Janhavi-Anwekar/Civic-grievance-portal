import re
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from schemas.complaint import LanguageCode, MOBILE_PATTERN

UserRole = Literal["citizen", "officer", "admin"]
OtpPurpose = Literal["register", "login", "complaint_submit"]


def _normalize_mobile(value: object) -> str:
    if not isinstance(value, str):
        raise ValueError("Mobile number must be a string.")
    digits = re.sub(r"\D", "", value.strip())
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    if not MOBILE_PATTERN.match(digits):
        raise ValueError(
            "Enter a valid 10-digit Indian mobile number starting with 6-9."
        )
    return digits


class RegisterStartRequest(BaseModel):
    # Explicitly forbid extra fields (e.g., role, departmentId) during public registration
    model_config = ConfigDict(extra="forbid")

    fullName: str = Field(..., min_length=2, max_length=120)
    mobileNumber: str = Field(..., min_length=10, max_length=15)
    email: Optional[EmailStr] = None
    password: Optional[str] = Field(default=None, min_length=6, max_length=128)
    address: str = Field(default="", max_length=300)
    preferredLanguage: LanguageCode = "en"
    consentAccepted: bool

    @field_validator("fullName", "address", mode="before")
    @classmethod
    def strip_strings(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value

    @field_validator("mobileNumber", mode="before")
    @classmethod
    def check_mobile(cls, value: object) -> str:
        return _normalize_mobile(value)

    @field_validator("email", mode="before")
    @classmethod
    def empty_email_to_none(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = value.strip().lower()
            return cleaned if cleaned else None
        return value

    @field_validator("consentAccepted")
    @classmethod
    def require_consent(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Consent to terms and privacy notice is required.")
        return value


class VerifyOtpRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mobileNumber: str = Field(..., min_length=10, max_length=15)
    otp: str = Field(..., min_length=6, max_length=6)

    @field_validator("mobileNumber", mode="before")
    @classmethod
    def check_mobile(cls, value: object) -> str:
        return _normalize_mobile(value)

    @field_validator("otp", mode="before")
    @classmethod
    def check_otp(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("OTP must be a 6-digit code.")
        cleaned = value.strip()
        if not re.fullmatch(r"\d{6}", cleaned):
            raise ValueError("OTP must be a 6-digit numeric code.")
        return cleaned


class ResendOtpRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mobileNumber: str = Field(..., min_length=10, max_length=15)
    purpose: OtpPurpose = "register"

    @field_validator("mobileNumber", mode="before")
    @classmethod
    def check_mobile(cls, value: object) -> str:
        return _normalize_mobile(value)


class LoginRequestOtpRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mobileNumber: str = Field(..., min_length=10, max_length=15)

    @field_validator("mobileNumber", mode="before")
    @classmethod
    def check_mobile(cls, value: object) -> str:
        return _normalize_mobile(value)


class OtpDispatchResponse(BaseModel):
    success: bool = True
    message: str
    expiresInSeconds: int
    resendCooldownSeconds: int
    deliveryMode: Literal["sms", "dev_local_file"]


class UserProfileOut(BaseModel):
    userId: str
    fullName: str
    mobileNumber: str
    email: Optional[str] = None
    address: str
    preferredLanguage: LanguageCode
    role: UserRole
    departmentId: Optional[str] = None
    isMobileVerified: bool
    createdAt: str


class AuthSessionResponse(BaseModel):
    success: bool = True
    user: UserProfileOut
    csrfToken: str


class ProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fullName: Optional[str] = Field(default=None, min_length=2, max_length=120)
    email: Optional[EmailStr] = None
    address: Optional[str] = Field(default=None, max_length=300)
    preferredLanguage: Optional[LanguageCode] = None

    @field_validator("fullName", "address", mode="before")
    @classmethod
    def strip_strings(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value

    @field_validator("email", mode="before")
    @classmethod
    def empty_email_to_none(cls, value: object) -> object:
        if isinstance(value, str):
            cleaned = value.strip().lower()
            return cleaned if cleaned else None
        return value


class AdminUserRoleUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: UserRole
    departmentId: Optional[str] = Field(default=None, max_length=64)
    isActive: Optional[bool] = None
