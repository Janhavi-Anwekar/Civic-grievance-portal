import logging
import os
from pathlib import Path
import tempfile
from typing import Optional
from fastapi import HTTPException, UploadFile, status
import httpx
from config.settings import Settings
from schemas.complaint import LanguageCode
from schemas.voice import VoiceTranscribeResponse, VoiceUploadResponse

logger = logging.getLogger(__name__)

MAX_AUDIO_BYTES = 15 * 1024 * 1024
MAX_UPLOAD_AUDIO_BYTES = 10 * 1024 * 1024
STREAM_CHUNK_BYTES = 64 * 1024

ALLOWED_AUDIO_MIME_TYPES = {
    "audio/webm",
    "video/webm",  # Some browsers emit video/webm container MIME for MediaRecorder
    "audio/ogg",
    "application/ogg",
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/mpeg",
    "audio/mp3",
    "audio/mp4",
    "audio/x-m4a",
    "audio/aac",
    "audio/flac",
}

ALLOWED_AUDIO_EXTENSIONS = {
    ".webm",
    ".ogg",
    ".opus",
    ".wav",
    ".mp3",
    ".mp4",
    ".m4a",
    ".aac",
    ".flac",
}


def _has_valid_audio_magic_bytes(header: bytes, ext: str) -> bool:
    if len(header) < 4:
        return False
    if ext == ".webm":
        return header.startswith(b"\x1a\x45\xdf\xa3")
    if ext in {".ogg", ".opus"}:
        return header.startswith(b"OggS")
    if ext == ".wav":
        return len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WAVE"
    if ext == ".flac":
        return header.startswith(b"fLaC")
    if ext in {".mp4", ".m4a"}:
        return len(header) >= 8 and header[4:8] == b"ftyp"
    if ext == ".mp3":
        if header.startswith(b"ID3"):
            return True
        return header[0] == 0xFF and (header[1] & 0xE0) == 0xE0
    if ext == ".aac":
        return header[0] == 0xFF and (header[1] & 0xF0) == 0xF0
    return False


async def receive_voice_upload(
    audio_file: UploadFile,
    language: LanguageCode,
    temp_dir: Optional[str] = None,
) -> VoiceUploadResponse:
    """
    Validate MIME type, extension, streaming <= 10 MB size, and actual audio
    magic bytes using temporary storage only. Never stores audio in PostgreSQL
    and guarantees temporary file cleanup in all success and failure paths.
    """
    raw_name = Path(audio_file.filename or "recording.webm").name
    ext = Path(raw_name).suffix.lower()
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=(
                "Unsupported audio file extension. Allowed formats: "
                "webm, ogg, opus, wav, mp3, mp4, m4a, aac, flac."
            ),
        )

    base_mime = (audio_file.content_type or "").split(";", 1)[0].strip().lower()
    if base_mime not in ALLOWED_AUDIO_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Unsupported audio MIME type.",
        )

    total_bytes = 0
    header_bytes = bytearray()
    temp_path: Optional[str] = None

    try:
        fd, temp_path = tempfile.mkstemp(
            prefix="jansetu_voice_",
            suffix=ext,
            dir=temp_dir,
        )
        with os.fdopen(fd, "wb") as tmp_out:
            while True:
                chunk = await audio_file.read(STREAM_CHUNK_BYTES)
                if not chunk:
                    break
                total_bytes += len(chunk)
                if total_bytes > MAX_UPLOAD_AUDIO_BYTES:
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail="Audio recording exceeds the 10 MB upload limit.",
                    )
                if len(header_bytes) < 16:
                    needed = 16 - len(header_bytes)
                    header_bytes.extend(chunk[:needed])
                tmp_out.write(chunk)

        if total_bytes == 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Uploaded audio recording is empty.",
            )

        if not _has_valid_audio_magic_bytes(bytes(header_bytes), ext):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Uploaded file content does not match a valid audio format.",
            )

        return VoiceUploadResponse(
            success=True,
            filename=raw_name,
            contentType=base_mime,
            sizeBytes=total_bytes,
            language=language,
            message="Audio recording received and validated successfully.",
        )
    finally:
        if temp_path and os.path.exists(temp_path):
            try:
                os.unlink(temp_path)
            except OSError:
                logger.warning("Failed to remove temporary audio file %s.", temp_path)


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
