import re
from typing import List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field, field_validator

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
    residentialAddress: str = Field(..., min_length=5, max_length=300)
    preferredLanguage: LanguageCode = "en"

    @field_validator("fullName", "residentialAddress", mode="before")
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


class ComplaintLocationIn(BaseModel):
    address: str = Field(..., min_length=3, max_length=200)
    city: str = Field(..., min_length=2, max_length=100)
    area: str = Field(..., min_length=2, max_length=100)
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


class ComplaintSubmissionRequest(BaseModel):
    citizenSnapshot: CitizenSnapshotIn
    title: Optional[str] = Field(default=None, max_length=200)
    description: str = Field(..., min_length=15, max_length=3000)
    inputLanguage: LanguageCode = "en"
    location: ComplaintLocationIn
    durationOfProblem: str = Field(..., min_length=1, max_length=100)
    affectedCount: Optional[int] = Field(default=None, ge=1, le=1000000)
    preferredDepartmentId: Optional[str] = Field(default=None, max_length=64)
    attachments: List[AttachmentMetadataIn] = Field(default_factory=list, max_length=10)
    inputMethod: InputMethod = "text"
    voiceTranscript: Optional[str] = Field(default=None, max_length=3000)

    @field_validator(
        "title",
        "description",
        "durationOfProblem",
        "preferredDepartmentId",
        "voiceTranscript",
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


class ComplaintSubmissionResponse(BaseModel):
    success: bool = True
    complaintId: str
    status: Literal["submitted"] = "submitted"
    submittedAt: str
    acknowledgement: str
    departmentId: str


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: str
    version: str
    timestamp: str
