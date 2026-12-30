from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator
from schemas.complaint import LanguageCode

KNOWN_DEPARTMENT_IDS = {
    "pwd",
    "water-supply",
    "sanitation",
    "public-health",
    "electricity",
    "revenue",
    "rural-development",
    "municipal-admin",
    "women-support",
    "child-protection",
    "social-justice",
    "education",
    "transport",
    "agriculture",
    "animal-husbandry",
    "food-civil-supplies",
    "police-safety",
    "disaster-management",
    "grievance-coordination",
}


class ExtractedCitizenFields(BaseModel):
    fullName: Optional[str] = None
    mobileNumber: Optional[str] = None
    email: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None


class ExtractedComplaintFields(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    subcategory: Optional[str] = None
    locationAddress: Optional[str] = None
    city: Optional[str] = None
    area: Optional[str] = None
    officialDepartmentId: Optional[str] = None
    wardNumber: Optional[str] = None
    durationOfProblem: Optional[str] = None
    affectedCount: Optional[int] = None
    preferredDepartmentId: Optional[str] = None


class VoiceUploadResponse(BaseModel):
    success: bool = True
    filename: str
    contentType: str
    sizeBytes: int
    language: LanguageCode
    message: str


class VoiceContext(BaseModel):
    previousText: Optional[str] = Field(default=None, max_length=3000)
    existingCitizen: Optional[ExtractedCitizenFields] = None
    existingComplaint: Optional[ExtractedComplaintFields] = None
    targetFields: Optional[list[str]] = None
    overwriteFields: Optional[list[str]] = None


class VoiceExtractRequest(VoiceContext):
    transcript: str = Field(..., min_length=3, max_length=4000)
    spokenLanguage: LanguageCode = "en"

    @field_validator("transcript", mode="before")
    @classmethod
    def clean_transcript(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip()
        return value


class GrievanceClassification(BaseModel):
    model_config = {"strict": True}

    # Only expose classification metadata, never the entire upstream citizen record.
    category_id: str | int | None = None
    category: str | None = None
    complaint_subcategory: str | None = None
    responsible_department_id: str | int | None = None
    responsible_department: str | None = None


class VoiceExtractResponse(BaseModel):
    coordinationToken: str | None = None
    reviewDescription: str | None = Field(default=None, exclude=True)
    securityNotice: Literal["filtered", "review"] | None = None
    grievance: GrievanceClassification | None = None
    citizenFields: ExtractedCitizenFields
    complaintFields: ExtractedComplaintFields
    missingFields: list[str]
    unclearFields: list[str]
    validated: bool
    validationErrors: dict[str, str]
    updatedFields: list[str] = Field(default_factory=list)
    followUpQuestions: list[str] = Field(default_factory=list)
    provider: Literal["remote_qwen", "grievance_ai"] = "remote_qwen"


class VoiceTranscribeResponse(BaseModel):
    transcript: str
    detectedLanguage: LanguageCode
    provider: Literal["remote_whisper", "grievance_ai"] = "remote_whisper"
    extraction: Optional[VoiceExtractResponse] = None
