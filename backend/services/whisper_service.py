import logging
from fastapi import HTTPException, UploadFile, status
import httpx
from config.settings import Settings
from schemas.complaint import LanguageCode
from schemas.voice import VoiceTranscribeResponse

logger = logging.getLogger(__name__)

MAX_AUDIO_BYTES = 15 * 1024 * 1024


async def transcribe_audio_remote(
    audio_file: UploadFile,
    language: LanguageCode,
    settings: Settings,
) -> VoiceTranscribeResponse:
    """
    Forward recorded audio to the configured external Whisper service over HTTP.
    Never loads or runs Whisper locally on this backend machine.
    """
    if not settings.whisper_api_url or not settings.whisper_api_url.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Remote Whisper transcription service is not configured yet. "
                "Please type or edit your complaint text directly."
            ),
        )

    content = await audio_file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Uploaded audio recording is empty.",
        )
    if len(content) > MAX_AUDIO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Audio recording exceeds the 15 MB limit.",
        )

    headers: dict[str, str] = {}
    if settings.whisper_api_key:
        headers["Authorization"] = f"Bearer {settings.whisper_api_key.strip()}"

    filename = audio_file.filename or "complaint.webm"
    content_type = audio_file.content_type or "audio/webm"

    try:
        async with httpx.AsyncClient(
            timeout=float(settings.ai_request_timeout_seconds)
        ) as client:
            response = await client.post(
                settings.whisper_api_url.strip(),
                headers=headers,
                data={"language": language},
                files={"file": (filename, content, content_type)},
            )
    except httpx.HTTPError as exc:
        logger.error("Remote Whisper transport error (%s).", type(exc).__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Remote speech-to-text service is unreachable. Please enter text manually.",
        )

    if response.status_code < 200 or response.status_code >= 300:
        logger.error("Remote Whisper returned HTTP %s.", response.status_code)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Remote speech-to-text service failed to transcribe the audio.",
        )

    try:
        payload = response.json()
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Remote speech-to-text service returned invalid JSON.",
        )

    transcript = str(payload.get("transcript") or payload.get("text") or "").strip()
    if not transcript:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No intelligible speech was detected in the recording.",
        )

    detected_lang = str(payload.get("language") or language).strip().lower()
    normalized_lang: LanguageCode = (
        detected_lang if detected_lang in {"en", "hi", "mr"} else language  # type: ignore[assignment]
    )

    return VoiceTranscribeResponse(
        transcript=transcript,
        detectedLanguage=normalized_lang,
        provider="remote_whisper",
    )
