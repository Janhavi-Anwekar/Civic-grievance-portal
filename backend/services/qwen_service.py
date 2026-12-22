import json
import logging
import re
from typing import Any, Optional
from fastapi import HTTPException, status
import httpx
from pydantic import EmailStr, TypeAdapter, ValidationError
from config.settings import Settings
from schemas.auth import _normalize_mobile
from schemas.complaint import LanguageCode
from schemas.voice import (
    KNOWN_DEPARTMENT_IDS,
    ExtractedCitizenFields,
    ExtractedComplaintFields,
    VoiceExtractResponse,
)

logger = logging.getLogger(__name__)
_EMAIL_ADAPTER = TypeAdapter(EmailStr)

CITIZEN_FIELD_KEYS = {
    "fullName",
    "mobileNumber",
    "email",
    "age",
    "gender",
    "residentialAddress",
}
VALID_GENDERS = {"male", "female", "other", "prefer_not_to_say"}
COMPLAINT_FIELD_KEYS = {
    "title",
    "description",
    "category",
    "subcategory",
    "locationAddress",
    "city",
    "area",
    "wardNumber",
    "durationOfProblem",
    "affectedCount",
    "preferredDepartmentId",
}

SYSTEM_PROMPT = """You extract structured civic grievance data from a citizen's transcript.
Return ONLY a strict JSON object with two keys: "citizen" and "complaint".
Never invent, guess, or fabricate missing values. If a field is not explicitly stated or is unclear, set it to null.
When targetFields are specified, extract values ONLY for those requested fields and set every other field to null.

Required JSON schema:
{
  "citizen": {
    "fullName": string | null,
    "mobileNumber": string | null,
    "email": string | null,
    "age": integer | null,
    "gender": "male" | "female" | "other" | "prefer_not_to_say" | null,
    "residentialAddress": string | null
  },
  "complaint": {
    "title": string | null,
    "description": string | null,
    "category": string | null,
    "subcategory": string | null,
    "locationAddress": string | null,
    "city": string | null,
    "area": string | null,
    "wardNumber": string | null,
    "durationOfProblem": string | null,
    "affectedCount": integer | null,
    "preferredDepartmentId": string | null
  }
}

Valid preferredDepartmentId values:
pwd, water-supply, sanitation, public-health, electricity, revenue,
rural-development, municipal-admin, women-support, child-protection, social-justice,
education, transport, agriculture, animal-husbandry, food-civil-supplies,
police-safety, disaster-management, grievance-coordination.
"""


def _strip_optional_text(value: Any, max_len: int) -> Optional[str]:
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    return cleaned[:max_len]


def _extract_json_object(raw_data: Any) -> dict[str, Any]:
    """Handle both direct JSON objects and Ollama/OpenAI chat envelope responses."""
    if isinstance(raw_data, dict):
        if "citizen" in raw_data or "complaint" in raw_data:
            return raw_data
        msg = raw_data.get("message")
        if isinstance(msg, dict) and isinstance(msg.get("content"), str):
            raw_text = msg["content"]
        elif isinstance(raw_data.get("choices"), list) and raw_data["choices"]:
            first = raw_data["choices"][0]
            raw_text = (
                first.get("message", {}).get("content", "")
                if isinstance(first, dict)
                else ""
            )
        elif isinstance(raw_data.get("response"), str):
            raw_text = raw_data["response"]
        else:
            raw_text = ""
    elif isinstance(raw_data, str):
        raw_text = raw_data
    else:
        raw_text = ""

    match = re.search(r"\{.*\}", raw_text, flags=re.DOTALL)
    if not match:
        raise ValueError("No JSON object found in Qwen response.")
    parsed = json.loads(match.group(0))
    if not isinstance(parsed, dict):
        raise ValueError("Extracted JSON root is not an object.")
    return parsed


def _sanitize_existing_citizen(
    existing: Optional[ExtractedCitizenFields],
    unclear_fields: list[str],
    validation_errors: dict[str, str],
) -> ExtractedCitizenFields:
    if existing is None:
        return ExtractedCitizenFields()

    c_name = _strip_optional_text(existing.fullName, 120)
    if c_name and len(c_name) < 2:
        unclear_fields.append("fullName")
        validation_errors["fullName"] = "Full name must be at least 2 characters."
        c_name = None

    c_mobile: Optional[str] = None
    raw_mobile = _strip_optional_text(existing.mobileNumber, 20)
    if raw_mobile:
        try:
            c_mobile = _normalize_mobile(raw_mobile)
        except ValueError as exc:
            unclear_fields.append("mobileNumber")
            validation_errors["mobileNumber"] = str(exc)

    c_email: Optional[str] = None
    raw_email = _strip_optional_text(existing.email, 120)
    if raw_email:
        try:
            c_email = str(_EMAIL_ADAPTER.validate_python(raw_email)).lower()
        except ValidationError:
            unclear_fields.append("email")
            validation_errors["email"] = "Enter a valid email address."

    c_age: Optional[int] = None
    if existing.age is not None and 1 <= existing.age <= 120:
        c_age = existing.age

    c_gender: Optional[str] = None
    raw_gender = _strip_optional_text(existing.gender, 32)
    if raw_gender and raw_gender.lower() in VALID_GENDERS:
        c_gender = raw_gender.lower()

    c_addr = _strip_optional_text(existing.residentialAddress, 300)
    if c_addr and len(c_addr) < 5:
        unclear_fields.append("residentialAddress")
        validation_errors["residentialAddress"] = (
            "Residential address must be at least 5 characters."
        )
        c_addr = None

    return ExtractedCitizenFields(
        fullName=c_name,
        mobileNumber=c_mobile,
        email=c_email,
        age=c_age,
        gender=c_gender,
        residentialAddress=c_addr,
    )


def _sanitize_existing_complaint(
    existing: Optional[ExtractedComplaintFields],
    unclear_fields: list[str],
    validation_errors: dict[str, str],
) -> ExtractedComplaintFields:
    if existing is None:
        return ExtractedComplaintFields()

    title = _strip_optional_text(existing.title, 200)
    description = _strip_optional_text(existing.description, 3000)
    if description and len(description) < 15:
        unclear_fields.append("description")
        validation_errors["description"] = (
            "Complaint description must be at least 15 characters."
        )
        description = None

    category = _strip_optional_text(existing.category, 120)
    if category and len(category) < 2:
        unclear_fields.append("category")
        validation_errors["category"] = "Category must be at least 2 characters."
        category = None

    subcategory = _strip_optional_text(existing.subcategory, 120)
    if subcategory and len(subcategory) < 2:
        unclear_fields.append("subcategory")
        validation_errors["subcategory"] = "Subcategory must be at least 2 characters."
        subcategory = None

    loc_addr = _strip_optional_text(existing.locationAddress, 200)
    if loc_addr and len(loc_addr) < 3:
        unclear_fields.append("locationAddress")
        validation_errors["locationAddress"] = "Location landmark must be at least 3 characters."
        loc_addr = None

    city = _strip_optional_text(existing.city, 100)
    if city and len(city) < 2:
        unclear_fields.append("city")
        validation_errors["city"] = "City must be at least 2 characters."
        city = None

    area = _strip_optional_text(existing.area, 100)
    if area and len(area) < 2:
        unclear_fields.append("area")
        validation_errors["area"] = "Area must be at least 2 characters."
        area = None

    ward = _strip_optional_text(existing.wardNumber, 50)
    duration = _strip_optional_text(existing.durationOfProblem, 100)
    affected = (
        existing.affectedCount
        if existing.affectedCount is not None and 1 <= existing.affectedCount <= 1_000_000
        else None
    )
    dept_id = _strip_optional_text(existing.preferredDepartmentId, 64)
    if dept_id and dept_id not in KNOWN_DEPARTMENT_IDS:
        dept_id = None

    return ExtractedComplaintFields(
        title=title,
        description=description,
        category=category,
        subcategory=subcategory,
        locationAddress=loc_addr,
        city=city,
        area=area,
        wardNumber=ward,
        durationOfProblem=duration,
        affectedCount=affected,
        preferredDepartmentId=dept_id,
    )


def validate_and_normalize_extraction(
    raw_extracted: dict[str, Any],
    transcript: str,
    is_authenticated: bool,
    existing_citizen: Optional[ExtractedCitizenFields] = None,
    existing_complaint: Optional[ExtractedComplaintFields] = None,
    target_fields: Optional[list[str]] = None,
    overwrite_fields: Optional[list[str]] = None,
) -> VoiceExtractResponse:
    """
    Validate all AI-extracted values on the backend without trusting raw model output.
    - Never invents missing values.
    - On follow-up turns (`existing_*` or `target_fields` provided), merges valid extracted
      fields into missing/unclear or explicitly targeted `overwrite_fields` without
      modifying or clearing unrelated valid fields.
    - Clears `citizenFields` when `is_authenticated=True` so saved DB profiles cannot be altered.
    - Optional fields (`email`, `affectedCount`, `title`, `wardNumber`, `preferredDepartmentId`)
      never block `validated=True` when omitted.
    """
    unclear_fields: list[str] = []
    validation_errors: dict[str, str] = {}
    updated_fields: list[str] = []

    raw_citizen = raw_extracted.get("citizen")
    if not isinstance(raw_citizen, dict):
        raw_citizen = {}
    raw_complaint = raw_extracted.get("complaint")
    if not isinstance(raw_complaint, dict):
        raw_complaint = {}

    is_follow_up = (
        existing_citizen is not None
        or existing_complaint is not None
        or bool(target_fields)
    )
    overwrite_set = set(overwrite_fields or [])
    target_set = set(target_fields or []) | overwrite_set

    def _should_accept(field_name: str, current_val: Any) -> bool:
        if field_name in overwrite_set:
            return True
        if target_set and field_name not in target_set:
            return False
        # Preserve already-valid values unless explicitly targeted for overwrite
        if current_val is not None:
            return False
        return True

    # 1. Citizen fields (ONLY extracted/merged for unauthenticated users)
    citizen_fields = ExtractedCitizenFields()
    if not is_authenticated:
        base_c = _sanitize_existing_citizen(
            existing_citizen, unclear_fields, validation_errors
        )

        if _should_accept("fullName", base_c.fullName):
            c_name = _strip_optional_text(raw_citizen.get("fullName"), 120)
            if c_name is not None:
                if len(c_name) < 2:
                    unclear_fields.append("fullName")
                    validation_errors["fullName"] = "Extracted name appears incomplete."
                else:
                    base_c.fullName = c_name
                    unclear_fields = [f for f in unclear_fields if f != "fullName"]
                    validation_errors.pop("fullName", None)
                    updated_fields.append("fullName")

        if _should_accept("mobileNumber", base_c.mobileNumber):
            raw_mobile = _strip_optional_text(raw_citizen.get("mobileNumber"), 20)
            if raw_mobile is not None:
                try:
                    base_c.mobileNumber = _normalize_mobile(raw_mobile)
                    unclear_fields = [f for f in unclear_fields if f != "mobileNumber"]
                    validation_errors.pop("mobileNumber", None)
                    updated_fields.append("mobileNumber")
                except ValueError as exc:
                    unclear_fields.append("mobileNumber")
                    validation_errors["mobileNumber"] = str(exc)

        if _should_accept("email", base_c.email):
            raw_email = _strip_optional_text(raw_citizen.get("email"), 120)
            if raw_email is not None:
                try:
                    base_c.email = str(_EMAIL_ADAPTER.validate_python(raw_email)).lower()
                    unclear_fields = [f for f in unclear_fields if f != "email"]
                    validation_errors.pop("email", None)
                    updated_fields.append("email")
                except ValidationError:
                    unclear_fields.append("email")
                    validation_errors["email"] = "Extracted email address is unclear."

        if _should_accept("age", base_c.age):
            raw_age = raw_citizen.get("age")
            if raw_age is not None:
                try:
                    parsed_age = int(raw_age)
                    if 1 <= parsed_age <= 120:
                        base_c.age = parsed_age
                        updated_fields.append("age")
                    else:
                        unclear_fields.append("age")
                except (TypeError, ValueError):
                    unclear_fields.append("age")

        if _should_accept("gender", base_c.gender):
            raw_gender = _strip_optional_text(raw_citizen.get("gender"), 32)
            if raw_gender is not None:
                normalized_gender = raw_gender.lower()
                if normalized_gender in VALID_GENDERS:
                    base_c.gender = normalized_gender
                    updated_fields.append("gender")
                else:
                    unclear_fields.append("gender")

        if _should_accept("residentialAddress", base_c.residentialAddress):
            c_addr = _strip_optional_text(raw_citizen.get("residentialAddress"), 300)
            if c_addr is not None:
                if len(c_addr) < 5:
                    unclear_fields.append("residentialAddress")
                    validation_errors["residentialAddress"] = (
                        "Extracted residential address is too short."
                    )
                else:
                    base_c.residentialAddress = c_addr
                    unclear_fields = [
                        f for f in unclear_fields if f != "residentialAddress"
                    ]
                    validation_errors.pop("residentialAddress", None)
                    updated_fields.append("residentialAddress")

        citizen_fields = base_c

    # 2. Complaint fields
    base_comp = _sanitize_existing_complaint(
        existing_complaint, unclear_fields, validation_errors
    )

    if _should_accept("title", base_comp.title):
        t_val = _strip_optional_text(raw_complaint.get("title"), 200)
        if t_val is not None:
            base_comp.title = t_val
            updated_fields.append("title")

    if _should_accept("description", base_comp.description):
        raw_desc = _strip_optional_text(raw_complaint.get("description"), 3000)
        # Only fall back to full transcript on initial intake when no description exists
        candidate_desc = raw_desc if is_follow_up else (raw_desc or transcript[:3000])
        if candidate_desc is not None:
            if len(candidate_desc.strip()) < 15:
                unclear_fields.append("description")
                validation_errors["description"] = (
                    "Complaint description must be at least 15 characters."
                )
            else:
                base_comp.description = candidate_desc
                unclear_fields = [f for f in unclear_fields if f != "description"]
                validation_errors.pop("description", None)
                updated_fields.append("description")

    if _should_accept("category", base_comp.category):
        cat_val = _strip_optional_text(raw_complaint.get("category"), 120)
        if cat_val is not None:
            if len(cat_val) < 2:
                unclear_fields.append("category")
                validation_errors["category"] = "Category must be at least 2 characters."
            else:
                base_comp.category = cat_val
                unclear_fields = [f for f in unclear_fields if f != "category"]
                validation_errors.pop("category", None)
                updated_fields.append("category")

    if _should_accept("subcategory", base_comp.subcategory):
        sub_val = _strip_optional_text(raw_complaint.get("subcategory"), 120)
        if sub_val is not None:
            if len(sub_val) < 2:
                unclear_fields.append("subcategory")
                validation_errors["subcategory"] = (
                    "Subcategory must be at least 2 characters."
                )
            else:
                base_comp.subcategory = sub_val
                unclear_fields = [f for f in unclear_fields if f != "subcategory"]
                validation_errors.pop("subcategory", None)
                updated_fields.append("subcategory")

    if _should_accept("locationAddress", base_comp.locationAddress):
        loc_val = _strip_optional_text(raw_complaint.get("locationAddress"), 200)
        if loc_val is not None:
            if len(loc_val) < 3:
                unclear_fields.append("locationAddress")
                validation_errors["locationAddress"] = (
                    "Extracted location landmark is too short."
                )
            else:
                base_comp.locationAddress = loc_val
                unclear_fields = [f for f in unclear_fields if f != "locationAddress"]
                validation_errors.pop("locationAddress", None)
                updated_fields.append("locationAddress")

    if _should_accept("city", base_comp.city):
        city_val = _strip_optional_text(raw_complaint.get("city"), 100)
        if city_val is not None:
            if len(city_val) < 2:
                unclear_fields.append("city")
                validation_errors["city"] = "City must be at least 2 characters."
            else:
                base_comp.city = city_val
                unclear_fields = [f for f in unclear_fields if f != "city"]
                validation_errors.pop("city", None)
                updated_fields.append("city")

    if _should_accept("area", base_comp.area):
        area_val = _strip_optional_text(raw_complaint.get("area"), 100)
        if area_val is not None:
            if len(area_val) < 2:
                unclear_fields.append("area")
                validation_errors["area"] = "Area must be at least 2 characters."
            else:
                base_comp.area = area_val
                unclear_fields = [f for f in unclear_fields if f != "area"]
                validation_errors.pop("area", None)
                updated_fields.append("area")

    if _should_accept("wardNumber", base_comp.wardNumber):
        ward_val = _strip_optional_text(raw_complaint.get("wardNumber"), 50)
        if ward_val is not None:
            base_comp.wardNumber = ward_val
            updated_fields.append("wardNumber")

    if _should_accept("durationOfProblem", base_comp.durationOfProblem):
        dur_val = _strip_optional_text(raw_complaint.get("durationOfProblem"), 100)
        if dur_val is not None:
            base_comp.durationOfProblem = dur_val
            unclear_fields = [f for f in unclear_fields if f != "durationOfProblem"]
            validation_errors.pop("durationOfProblem", None)
            updated_fields.append("durationOfProblem")

    if _should_accept("affectedCount", base_comp.affectedCount):
        raw_affected = raw_complaint.get("affectedCount")
        if raw_affected is not None:
            try:
                parsed_count = int(raw_affected)
                if 1 <= parsed_count <= 1_000_000:
                    base_comp.affectedCount = parsed_count
                    updated_fields.append("affectedCount")
                else:
                    unclear_fields.append("affectedCount")
            except (TypeError, ValueError):
                unclear_fields.append("affectedCount")

    if _should_accept("preferredDepartmentId", base_comp.preferredDepartmentId):
        dept_id = _strip_optional_text(raw_complaint.get("preferredDepartmentId"), 64)
        if dept_id is not None:
            if dept_id not in KNOWN_DEPARTMENT_IDS:
                unclear_fields.append("preferredDepartmentId")
            else:
                base_comp.preferredDepartmentId = dept_id
                updated_fields.append("preferredDepartmentId")

    # 3. Evaluate mandatory completeness over merged state (optional fields never block)
    missing_fields: list[str] = []
    if not is_authenticated:
        if not citizen_fields.fullName:
            missing_fields.append("fullName")
        if not citizen_fields.mobileNumber:
            missing_fields.append("mobileNumber")
        if not citizen_fields.residentialAddress:
            missing_fields.append("residentialAddress")

    if len(base_comp.description or "") < 15:
        missing_fields.append("description")
    if not is_authenticated:
        if not base_comp.category:
            missing_fields.append("category")
        if not base_comp.subcategory:
            missing_fields.append("subcategory")
    if not base_comp.locationAddress:
        missing_fields.append("locationAddress")
    if not base_comp.city:
        missing_fields.append("city")
    if not base_comp.area:
        missing_fields.append("area")
    if not base_comp.durationOfProblem:
        missing_fields.append("durationOfProblem")

    blocking_unclear = set(unclear_fields) & (
        {"fullName", "mobileNumber", "residentialAddress"}
        | {"description", "category", "subcategory", "locationAddress", "city", "area", "durationOfProblem"}
    )
    is_valid = len(missing_fields) == 0 and len(blocking_unclear) == 0

    return VoiceExtractResponse(
        citizenFields=citizen_fields,
        complaintFields=base_comp,
        missingFields=missing_fields,
        unclearFields=sorted(set(unclear_fields)),
        validated=is_valid,
        validationErrors=validation_errors,
        updatedFields=updated_fields,
        provider="remote_qwen",
    )


async def extract_complaint_with_remote_qwen(
    transcript: str,
    spoken_language: LanguageCode,
    is_authenticated: bool,
    settings: Settings,
    existing_citizen: Optional[ExtractedCitizenFields] = None,
    existing_complaint: Optional[ExtractedComplaintFields] = None,
    target_fields: Optional[list[str]] = None,
    overwrite_fields: Optional[list[str]] = None,
) -> VoiceExtractResponse:
    """
    Call the configured remote Qwen extraction service via HTTP and strictly
    validate its JSON output on the backend. Never runs any local LLM here.
    """
    if not settings.qwen_api_url or not settings.qwen_api_url.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Remote Qwen extraction service is not configured yet. "
                "Please review and fill the complaint form fields manually."
            ),
        )

    headers: dict[str, str] = {"Content-Type": "application/json"}
    if settings.qwen_api_key:
        headers["Authorization"] = f"Bearer {settings.qwen_api_key.strip()}"

    requested = sorted(set(target_fields or []) | set(overwrite_fields or []))
    context_lines = [
        f"Spoken language: {spoken_language}",
        f"Authenticated user (do not extract citizen fields): {is_authenticated}",
    ]
    if requested:
        context_lines.append(
            f"Target fields requested in this follow-up/correction: {', '.join(requested)}. "
            "Extract ONLY these fields if mentioned; set all other fields to null."
        )
    if existing_complaint is not None:
        context_lines.append(
            "Other valid details have already been captured; do not repeat or overwrite unrelated fields."
        )
    context_lines.append(f"Transcript:\n{transcript}")

    request_body = {
        "model": settings.qwen_model,
        "stream": False,
        "format": "json",
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": "\n".join(context_lines)},
        ],
    }

    try:
        async with httpx.AsyncClient(
            timeout=float(settings.ai_request_timeout_seconds)
        ) as client:
            response = await client.post(
                settings.qwen_api_url.strip(),
                headers=headers,
                json=request_body,
            )
    except httpx.HTTPError as exc:
        logger.error("Remote Qwen transport error (%s).", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Remote AI extraction service is unreachable. Please fill fields manually.",
        )

    if response.status_code < 200 or response.status_code >= 300:
        logger.error("Remote Qwen returned HTTP %s.", response.status_code)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Remote AI extraction service returned an error. Please review manually.",
        )

    try:
        parsed_json = _extract_json_object(response.json())
    except (ValueError, json.JSONDecodeError) as exc:
        logger.error("Remote Qwen JSON parse failure (%s).", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Remote AI extraction output was not valid structured JSON.",
        )

    return validate_and_normalize_extraction(
        parsed_json,
        transcript=transcript,
        is_authenticated=is_authenticated,
        existing_citizen=existing_citizen,
        existing_complaint=existing_complaint,
        target_fields=target_fields,
        overwrite_fields=overwrite_fields,
    )
