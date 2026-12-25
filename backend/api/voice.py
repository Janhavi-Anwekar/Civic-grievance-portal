from typing import Optional
from fastapi import APIRouter, Depends, File, Form, UploadFile
from api.dependencies import get_optional_session_and_user
from config.settings import Settings, get_settings
from models.auth import AuthSession
from models.user import User
from schemas.complaint import LanguageCode
from schemas.voice import (
    VoiceExtractRequest,
    VoiceExtractResponse,
    VoiceTranscribeResponse,
    VoiceUploadResponse,
)
from services import qwen_service, whisper_service

router = APIRouter(prefix="/voice", tags=["Voice & Remote AI Intake"])


@router.post("/upload", response_model=VoiceUploadResponse)
async def upload_voice_complaint_audio(
    file: UploadFile = File(...),
    language: LanguageCode = Form("en"),
) -> VoiceUploadResponse:
    """
    Receive a recorded audio file via multipart/form-data, validate type,
    streaming size (<= 10 MB), and audio magic bytes in temporary storage,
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
) -> VoiceTranscribeResponse:
    """Forward recorded audio to the external Whisper service."""
    return await whisper_service.transcribe_audio_remote(
        audio_file=file,
        language=language,
        settings=settings,
    )


@router.post("/extract", response_model=VoiceExtractResponse)
async def extract_voice_complaint_fields(
    payload: VoiceExtractRequest,
    settings: Settings = Depends(get_settings),
    optional_session: Optional[tuple[AuthSession, User]] = Depends(
        get_optional_session_and_user
    ),
) -> VoiceExtractResponse:
    """
    Send a transcript to the external Qwen extraction service and validate the
    structured JSON on the backend. When authenticated, ignores citizen fields
    so saved DB profile values are never overwritten.
    """
    is_authenticated = optional_session is not None
    return await qwen_service.extract_complaint_with_remote_qwen(
        transcript=payload.transcript,
        spoken_language=payload.spokenLanguage,
        is_authenticated=is_authenticated,
        settings=settings,
        existing_citizen=payload.existingCitizen,
        existing_complaint=payload.existingComplaint,
        target_fields=payload.targetFields,
        overwrite_fields=payload.overwriteFields,
    )
