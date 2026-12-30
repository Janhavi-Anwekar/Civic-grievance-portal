"""Backend-only transport and translation for the GrievanceAI HTTP API."""
import re
from pathlib import Path

import httpx
from pydantic import ValidationError
from fastapi import HTTPException, UploadFile

from config.settings import Settings
from schemas.complaint import LanguageCode
from schemas.voice import (
    GrievanceClassification, KNOWN_DEPARTMENT_IDS, VoiceContext, VoiceExtractRequest,
    VoiceExtractResponse, VoiceTranscribeResponse,
)
from services import coordination, grievance_guard as guard
from services.department_ids import DEPARTMENTS, OFFICIAL_IDS
from services.qwen_service import validate_and_normalize_extraction
from services.whisper_service import receive_voice_upload

INVALID = "Invalid response from the voice service. Please review the form manually."
UNAVAILABLE = "Voice service unavailable. You can still fill in the form manually."


async def _request(settings: Settings, path: str, **kwargs) -> dict:
    if not settings.ai_base_url:
        raise HTTPException(503, UNAVAILABLE)
    key = settings.ai_api_key.get_secret_value().strip() if settings.ai_api_key else ""
    timeout = httpx.Timeout(connect=settings.ai_connect_timeout_seconds,
                            read=settings.ai_read_timeout_seconds, write=30, pool=10)
    try:
        async with httpx.AsyncClient(timeout=timeout, trust_env=False,
                                     headers={"X-API-Key": key} if key else {}) as client:
            url = settings.ai_base_url.rstrip("/") + path
            response = await client.post(url, **kwargs) if kwargs else await client.get(url)
        if response.status_code != 200:
            raise HTTPException(503 if response.status_code == 503 else 502, UNAVAILABLE)
        data = response.json()
    except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout):
        raise HTTPException(503, UNAVAILABLE) from None
    except httpx.TimeoutException:
        raise HTTPException(504, "Voice processing timed out. You can continue manually.") from None
    except (httpx.HTTPError, httpx.InvalidURL, ValueError):
        raise HTTPException(502, INVALID) from None
    if not isinstance(data, dict) or data.get("ok") is not True:
        raise HTTPException(502, INVALID)
    return data


async def check_ai_health(settings: Settings) -> bool:
    await _request(settings, "/api/health")
    return True


def resolve_department_slug(g: dict, validation: dict) -> str | None:
    if (validation.get("department_source") != "csv_master"
            or validation.get("valid") is False
            or g.get("classification_status") != "classified"):
        return None
    candidate = DEPARTMENTS.get(str(g.get("responsible_department_id")))
    name = g.get("responsible_department")
    if candidate and isinstance(name, str):
        expected, slug = candidate
        if name.strip().casefold() == expected.casefold() and slug in KNOWN_DEPARTMENT_IDS:
            return slug
    return None


def map_grievance_fields(data: dict, authenticated: bool) -> dict:
    g = data.get("grievance")
    validation = data.get("validation", {})
    if not isinstance(g, dict) or not isinstance(validation, dict):
        raise HTTPException(502, INVALID)
    names = {
        "title": "problem_summary", "description": "complaint_description",
        "category": "category", "subcategory": "complaint_subcategory",
        "durationOfProblem": "duration", "locationAddress": "complete_location",
        "city": "city", "area": "area", "wardNumber": "ward_number",
    }
    citizen_names = {"fullName": "citizen_name", "mobileNumber": "phone_number",
                     "email": "email",
                     "age": "age", "gender": "gender"}
    keys = set(names.values()) | set(citizen_names.values()) | {"affected_people", "location_landmark"}
    keys.update(GrievanceClassification.model_fields)
    if not keys.intersection(g) or any(
        g.get(k) is not None and type(g[k]) not in (str, int) for k in keys
    ):
        raise HTTPException(502, INVALID)
    citizen = {} if authenticated else {k: g.get(v) for k, v in citizen_names.items()}
    if isinstance(citizen.get("mobileNumber"), int):
        citizen["mobileNumber"] = str(citizen["mobileNumber"])
    complaint = {k: g.get(v) for k, v in names.items()}
    landmark = g.get("location_landmark")
    if not str(complaint["locationAddress"] or "").strip() and isinstance(landmark, str):
        complaint["locationAddress"] = landmark.strip()
    if type(complaint["wardNumber"]) is int:
        complaint["wardNumber"] = str(complaint["wardNumber"])
    count = re.fullmatch(r"(?:about\s+|approximately\s+)?(\d{1,7})(?:\s+(?:people|persons|residents))?",
                         str(g.get("affected_people")).strip(), re.I)
    complaint["affectedCount"] = int(count[1]) if count else None
    complaint["preferredDepartmentId"] = resolve_department_slug(g, validation)
    return {"citizen": citizen, "complaint": complaint}


def _extract(data: dict, transcript: str, context: VoiceContext,
             authenticated: bool, source: str, detected: bool = False) -> VoiceExtractResponse:
    transcript, local = guard.scan(transcript)
    if local and len(transcript) < 3:
        guard.reject(source, local)
    upstream = guard.assessment(data)
    excerpt = guard.cleaned_excerpt(data, transcript) if upstream else None
    if source == "text" and upstream and not excerpt:
        upstream.add("review")
    flags = local | upstream
    mapped = map_grievance_fields(data, authenticated)
    for group in mapped.values():
        for key, value in group.items():
            if isinstance(value, str):
                cleaned, reasons = guard.scan(value)
                flags.update(reasons)
                if reasons:
                    group[key] = cleaned or None
    if "review" in flags:
        # Uncertain AI output cannot determine routing. Preserve the citizen's report.
        for field in ("category", "subcategory", "preferredDepartmentId"):
            mapped["complaint"][field] = None
    if flags:
        guard.audit(source, flags, "review" if "review" in flags else "filtered")
    try:
        grievance = GrievanceClassification.model_validate(data["grievance"])
    except ValidationError:
        raise HTTPException(502, INVALID) from None

    # A reclassification replaces the linked fields together. An unrelated
    # selective correction (e.g. phone only) must not change routing.
    existing = context.existingComplaint
    selected = set(context.targetFields or []) | set(context.overwriteFields or [])
    linked = {"category", "subcategory", "preferredDepartmentId"}
    reclassifying = selected & (linked | {"description"} | GrievanceClassification.model_fields.keys())
    refresh = (
        existing is not None
        and (bool(reclassifying) or (not selected and bool(context.previousText)))
        and (bool(grievance.category or grievance.complaint_subcategory)
             or data["grievance"].get("classification_status") in ("classified", "unresolved")
             or (bool(reclassifying) and bool(grievance.model_fields_set)))
    )
    overwrite = context.overwriteFields
    if refresh:
        existing = existing.model_copy(update=dict.fromkeys(linked))
        overwrite = sorted(linked.union(overwrite or []))

    result = validate_and_normalize_extraction(
        raw_extracted=mapped,
        transcript=transcript, is_authenticated=authenticated,
        existing_citizen=None if authenticated else context.existingCitizen,
        existing_complaint=existing,
        target_fields=context.targetFields, overwrite_fields=overwrite,
    )
    if "review" not in flags and source == "text":
        result.reviewDescription = excerpt
    result.grievance = None if "review" in flags else grievance
    if flags or detected:
        result.securityNotice = "review" if "review" in flags else "filtered"
    if refresh:
        for field in sorted(linked):
            if getattr(context.existingComplaint, field) and not getattr(result.complaintFields, field):
                result.updatedFields.append(field)
    result.complaintFields.officialDepartmentId = OFFICIAL_IDS.get(
        result.complaintFields.preferredDepartmentId or ""
    )
    if not selected or reclassifying:
        result.coordinationToken = coordination.issue(data["grievance"], result, transcript)
    result.provider = "grievance_ai"
    questions = data.get("follow_up_questions", [])
    if not authenticated and isinstance(questions, list):
        result.followUpQuestions = [q for q in questions if isinstance(q, str) and not guard.scan(q)[1]]
    return result


async def process_voice_grievance(audio_file: UploadFile, language: LanguageCode,
                                  context: VoiceContext, authenticated: bool,
                                  settings: Settings) -> VoiceTranscribeResponse:
    if not settings.ai_base_url:
        raise HTTPException(503, UNAVAILABLE)
    info = await receive_voice_upload(audio_file, language)
    await audio_file.seek(0)
    filename = "recording" + Path(info.filename).suffix.lower()
    data = await _request(settings, "/api/voice-grievance", data={"language": language},
                          files={"audio": (filename, await audio_file.read(), info.contentType)})
    transcript = data.get("raw_transcription")
    if not isinstance(transcript, str) or not transcript.strip():
        raise HTTPException(502, INVALID)
    return VoiceTranscribeResponse(
        transcript=transcript.strip(), detectedLanguage=language, provider="grievance_ai",
        extraction=_extract(data, transcript.strip(), context, authenticated, "voice"),
    )


async def extract_text_grievance(payload: VoiceExtractRequest, authenticated: bool,
                                 settings: Settings) -> VoiceExtractResponse:
    source = "correction" if payload.targetFields or payload.overwriteFields else (
        "followUp" if payload.previousText else "text")
    clean, flags = guard.scan(payload.transcript)
    previous, previous_flags = guard.scan(payload.previousText)
    flags.update(previous_flags)
    if flags and len(clean) < 3:
        guard.reject(source, flags)
    guard.audit(source, flags, "filtered")
    body = {"text": clean, "language": payload.spokenLanguage}
    if previous and previous.strip() != clean:
        body["previous_text"] = previous
    data = await _request(settings, "/api/extract-grievance", json=body)
    return _extract(data, clean, payload, authenticated, source, bool(flags))
