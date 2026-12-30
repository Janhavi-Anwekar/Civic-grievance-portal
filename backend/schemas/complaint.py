import re
from typing import List, Literal, Optional
import uuid
from datetime import datetime, timezone
from pydantic import AwareDatetime, AliasChoices, BaseModel, ConfigDict, EmailStr, Field, field_validator

LanguageCode = Literal["en", "hi", "mr"]
GenderOption = Literal["male", "female", "other", "prefer_not_to_say"]
InputMethod = Literal["text", "voice"]

MOBILE_PATTERN = re.compile(r"^[6-9]\d{9}$")


class CitizenSnapshotIn(BaseModel):
    fullName: str = Field(..., min_length=2, max_length=120)
    mobileNumber: str = Field(..., min_length=10, max_length=15)
    email: Optional[EmailStr] = None
    age: Optional[int] = Field(default=None, ge=1, le=120)
    gender: Optional[GenderOption] = "prefer_not_to_say"
    preferredLanguage: LanguageCode = "en"

    @field_validator("fullName", mode="before")
    @classmethod
    def strip_required_strings(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value

    @field_validator("mobileNumber", mode="before")
    @classmethod
    def validate_mobile(cls, value: object) -> str:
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

    @field_validator("email", mode="before")
    @classmethod
    def empty_email_to_none(cls, value: object) -> object:
        if isinstance(value, str) and value.strip() == "":
            return None
        return value


class MapPoint(BaseModel):
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lon: float = Field(ge=-180, le=180, allow_inf_nan=False)


class ComplaintLocationIn(BaseModel):
    point: MapPoint | None = None
    address: str = Field(..., min_length=3, max_length=200)
    city: Optional[str] = Field(default=None, max_length=100)
    area: Optional[str] = Field(default=None, max_length=100)
    wardNumber: Optional[str] = Field(default=None, max_length=50)

    @field_validator("address", "city", "area", "wardNumber", mode="before")
    @classmethod
    def strip_location_strings(cls, value: object) -> object:
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return value


class AttachmentMetadataIn(BaseModel):
    id: str = Field(..., min_length=1, max_length=80)
    name: str = Field(..., min_length=1, max_length=255)
    sizeLabel: str = Field(..., min_length=1, max_length=40)


class TextClassificationRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    description: str = Field(min_length=15, max_length=3000)
    inputLanguage: LanguageCode


class ClassificationNotice(BaseModel):
    coordinationToken: str | None = Field(default=None, max_length=150000)
    securityNotice: Literal["filtered", "review"]


class TextClassification(BaseModel):
    coordinationToken: str | None = Field(default=None, max_length=150000)
    reviewDescription: str | None = None
    securityNotice: Literal["filtered", "review"] | None = None
    categoryId: str
    category: str
    subcategory: str
    preferredDepartmentId: str
    officialDepartmentId: str


class ComplaintSubmissionRequest(BaseModel):
    occurredAt: AwareDatetime | None = None
    approximateTime: bool = False
    infrastructureId: str | None = Field(default=None, pattern=r"^[A-Za-z0-9_-]{2,48}$")

    @field_validator("occurredAt")
    @classmethod
    def past_time(cls, value):
        if value and value > datetime.now(timezone.utc):
            raise ValueError("Incident time must not be in the future.")
        return value

    coordinationToken: str | None = Field(default=None, max_length=150000)
    citizenSnapshot: Optional[CitizenSnapshotIn] = None
    title: Optional[str] = Field(default=None, max_length=200)
    description: str = Field(..., min_length=15, max_length=3000)
    categoryId: Optional[str] = Field(
        default=None, strict=True, pattern=r"^C[0-9]{3}$",
        validation_alias=AliasChoices("categoryId", "category_id"),
    )
    category: Optional[str] = Field(default=None, max_length=120)
    subcategory: Optional[str] = Field(default=None, max_length=120)
    inputLanguage: LanguageCode = "en"
    location: ComplaintLocationIn
    durationOfProblem: str = Field(..., min_length=1, max_length=100)
    affectedCount: Optional[int] = Field(default=None, ge=1, le=1000000)
    preferredDepartmentId: Optional[str] = Field(default=None, max_length=64)
    attachments: List[AttachmentMetadataIn] = Field(default_factory=list, max_length=10)
    inputMethod: InputMethod = "text"
    voiceTranscript: Optional[str] = Field(default=None, max_length=3000)
    idempotencyKey: Optional[str] = Field(default=None, min_length=8, max_length=64)

    @field_validator(
        "title",
        "description",
        "category",
        "subcategory",
        "durationOfProblem",
        "preferredDepartmentId",
        "voiceTranscript",
        "idempotencyKey",
        mode="before",
    )
    @classmethod
    def strip_text_fields(cls, value: object) -> object:
        if isinstance(value, str):
            stripped = value.strip()
            return stripped if stripped else None
        return value

    @field_validator("description")
    @classmethod
    def ensure_non_empty_description(cls, value: str) -> str:
        if not value or len(value.strip()) < 15:
            raise ValueError("Complaint description must be at least 15 characters.")
        return value


class GuestComplaintInitiateRequest(ComplaintSubmissionRequest):
    citizenSnapshot: CitizenSnapshotIn
    category: Optional[str] = Field(default=None, min_length=2, max_length=120)
    subcategory: Optional[str] = Field(default=None, min_length=2, max_length=120)
    idempotencyKey: str = Field(..., min_length=8, max_length=64)


class GuestComplaintInitiateResponse(BaseModel):
    success: bool = True
    submissionToken: str
    expiresInSeconds: int
    resendCooldownSeconds: int
    deliveryMode: Literal["sms", "dev_local_file"]
    message: str


class GuestComplaintVerifyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    submissionToken: uuid.UUID
    otp: str = Field(..., min_length=6, max_length=6)

    @field_validator("otp", mode="before")
    @classmethod
    def validate_otp_digits(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("OTP must be a 6-digit code.")
        cleaned = value.strip()
        if not re.fullmatch(r"\d{6}", cleaned):
            raise ValueError("OTP must be a 6-digit numeric code.")
        return cleaned


class GuestComplaintResendRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    submissionToken: uuid.UUID


class ComplaintSubmissionResponse(BaseModel):
    categoryId: Optional[str] = None
    success: bool = True
    complaintId: str
    status: Literal["submitted", "assigned"] = "submitted"
    submittedAt: str
    acknowledgement: str
    departmentId: Optional[str]


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str
    version: str
    database: Literal["connected", "unavailable"]
    timestamp: str


ComplaintStatusLiteral = Literal[
    "submitted",
    "under_review",
    "assigned",
    "in_progress",
    "awaiting_citizen",
    "resolved",
    "closed",
    "rejected",
]


class ComplaintSummaryOut(BaseModel):
    categoryId: Optional[str] = None
    complaintId: str
    userId: str
    title: Optional[str] = None
    description: str
    category: Optional[str] = None
    subcategory: Optional[str] = None
    departmentId: Optional[str] = None
    assignedEmployee: str | None = None
    locationAddress: str
    locationCity: str
    locationArea: str
    locationWard: Optional[str] = None
    duration: str
    affectedCount: Optional[int] = None
    inputLanguage: LanguageCode
    inputMethod: InputMethod = "text"
    status: ComplaintStatusLiteral
    officerNotes: Optional[str] = None
    createdAt: str
    updatedAt: str


class OfficerComplaintOut(ComplaintSummaryOut):
    needsIntervention: bool = False
    transferRequested: bool = False
    evidenceIds: list[int] = Field(default_factory=list)
    citizenName: str


class OfficerComplaintUpdateRequest(BaseModel):
    status: ComplaintStatusLiteral
    officerNotes: Optional[str] = Field(default=None, max_length=1500)
    resolutionDescription: Optional[str] = Field(default=None, max_length=1500)
    forwardToCoordination: bool = False


class PublicTrackComplaintRequest(BaseModel):
    complaintId: str = Field(..., min_length=4, max_length=32)
    mobileNumber: str = Field(..., min_length=10, max_length=15)

    @field_validator("complaintId", mode="before")
    @classmethod
    def normalize_complaint_id(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("Complaint ID must be a string.")
        cleaned = value.strip().upper()
        if not cleaned or not re.fullmatch(r"[A-Z0-9-]{4,32}", cleaned):
            raise ValueError("Enter a valid Complaint / Tracking ID.")
        return cleaned

    @field_validator("mobileNumber", mode="before")
    @classmethod
    def normalize_mobile(cls, value: object) -> str:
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


class PublicTrackComplaintResponse(BaseModel):
    complaintId: str
    departmentId: Optional[str]
    status: ComplaintStatusLiteral
    createdAt: str
    updatedAt: str
    statusSummary: str


