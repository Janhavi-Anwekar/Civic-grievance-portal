from typing import Optional
from pydantic import ValidationError
from fastapi import HTTPException, APIRouter, Depends, File, Form, UploadFile
from api.dependencies import get_optional_session_and_user
from config.settings import Settings, get_settings
from models.auth import AuthSession
from models.user import User
from schemas.complaint import LanguageCode
from schemas.voice import (
    VoiceContext,
    VoiceExtractRequest,
    VoiceExtractResponse,
    VoiceTranscribeResponse,
    VoiceUploadResponse,
)
from services import grievance_ai_adapter, whisper_service

router = APIRouter(prefix="/voice", tags=["Voice & Remote AI Intake"])


@router.post("/upload", response_model=VoiceUploadResponse)
async def upload_voice_complaint_audio(
    file: UploadFile = File(...),
    language: LanguageCode = Form("en"),
) -> VoiceUploadResponse:
    """
    Receive a recorded audio file via multipart/form-data, validate type,
    streaming size (<= 15 MB), and audio magic bytes in temporary storage,
    and clean up immediately without persisting to PostgreSQL or calling AI.
    """
    return await whisper_service.receive_voice_upload(
        audio_file=file,
        language=language,
    )


@router.post("/transcribe", response_model=VoiceTranscribeResponse)
async def transcribe_voice_complaint(
    file: UploadFile = File(...),
    language: LanguageCode = Form("en"),
    settings: Settings = Depends(get_settings),
    context: Optional[str] = Form(None),
    optional_session: Optional[tuple[AuthSession, User]] = Depends(get_optional_session_and_user),
) -> VoiceTranscribeResponse:
    try:
        current = VoiceContext.model_validate_json(context) if context else VoiceContext()
    except ValidationError:
        raise HTTPException(422, "Invalid voice correction context.") from None
    return await grievance_ai_adapter.process_voice_grievance(
        file, language, current, optional_session is not None, settings
    )


@router.post("/extract", response_model=VoiceExtractResponse)
async def extract_voice_complaint_fields(
    payload: VoiceExtractRequest,
    settings: Settings = Depends(get_settings),
    optional_session: Optional[tuple[AuthSession, User]] = Depends(
        get_optional_session_and_user
    ),
) -> VoiceExtractResponse:
    return await grievance_ai_adapter.extract_text_grievance(
        payload, optional_session is not None, settings
    )
