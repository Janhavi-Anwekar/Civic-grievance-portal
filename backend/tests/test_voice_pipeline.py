import json
from pathlib import Path
import sys
import uuid
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient

from api.dependencies import get_optional_session_and_user
from config.settings import Settings, get_settings
from main import app
from models.auth import AuthSession
from models.user import User


def _dummy_response(status_code: int, body: dict) -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = body
    return resp


def run_voice_pipeline_tests() -> None:
    client = TestClient(app)

    # 1. Unconfigured remote URLs must return explicit 503 (never fabricate transcripts)
    unconfigured = Settings(
        whisper_api_url=None,
        qwen_api_url=None,
        postgres_password="test",
        auth_secret="x" * 32,
    )
    app.dependency_overrides[get_settings] = lambda: unconfigured

    r_whisper_unconf = client.post(
        "/api/voice/transcribe",
        files={"file": ("voice.webm", b"RIFF0000", "audio/webm")},
        data={"language": "mr"},
    )
    assert r_whisper_unconf.status_code == 503, r_whisper_unconf.text

    r_qwen_unconf = client.post(
        "/api/voice/extract",
        json={"transcript": "Water supply is leaking near colony gate.", "spokenLanguage": "en"},
    )
    assert r_qwen_unconf.status_code == 503, r_qwen_unconf.text
    print("PASS 1: Unconfigured remote Whisper & Qwen fail closed with HTTP 503")

    # 2. Configured remote Whisper & Qwen (mocked HTTP) for Unregistered Guest
    configured = Settings(
        whisper_api_url="http://whisper-laptop:9000/transcribe",
        qwen_api_url="http://qwen-laptop:11434/api/chat",
        postgres_password="test",
        auth_secret="x" * 32,
    )
    app.dependency_overrides[get_settings] = lambda: configured
    app.dependency_overrides[get_optional_session_and_user] = lambda: None

    async def mock_whisper_post(self, url, **kwargs):
        assert url == "http://whisper-laptop:9000/transcribe"
        return _dummy_response(
            200,
            {"transcript": "Drinking water pipe leak at Vazirabad Nanded since 3 days", "language": "en"},
        )

    with patch("httpx.AsyncClient.post", new=mock_whisper_post):
        r_tr = client.post(
            "/api/voice/transcribe",
            files={"file": ("audio.webm", b"WEBM_BYTES", "audio/webm")},
            data={"language": "en"},
        )
    assert r_tr.status_code == 200, r_tr.text
    assert r_tr.json()["transcript"].startswith("Drinking water pipe leak")

    # Verify Hindi & Marathi spoken languages are forwarded explicitly to Whisper
    for lang_code in ("hi", "mr"):
        async def mock_lang_whisper(self, url, **kwargs):
            assert kwargs.get("data", {}).get("language") == lang_code
            return _dummy_response(
                200,
                {"transcript": f"Sample {lang_code} grievance transcript", "language": lang_code},
            )

        with patch("httpx.AsyncClient.post", new=mock_lang_whisper):
            r_lang = client.post(
                "/api/voice/transcribe",
                files={"file": ("audio.webm", b"WEBM_BYTES", "audio/webm")},
                data={"language": lang_code},
            )
        assert r_lang.status_code == 200, r_lang.text
        assert r_lang.json()["detectedLanguage"] == lang_code

    # 2A. Initial extraction: partial citizen & complaint details; optional email omitted/unclear shouldn't hide missing mandatory fields
    async def mock_qwen_initial_post(self, url, **kwargs):
        content = json.dumps(
            {
                "citizen": {
                    "fullName": "Asha Shinde",
                    "mobileNumber": "12345",  # Invalid -> flagged unclear & cleared
                    "email": None,  # Optional -> must not block once mandatory fields complete
                    "residentialAddress": None,
                },
                "complaint": {
                    "title": "Water leak near Vazirabad",
                    "description": "Drinking water pipe leaking near Vazirabad road since 3 days.",
                    "category": "Water Supply",
                    "subcategory": None,
                    "locationAddress": "Opposite Vazirabad Bus Stop",
                    "city": "Nanded",
                    "area": None,
                    "wardNumber": "Ward 4",
                    "durationOfProblem": "3 days",
                    "affectedCount": 20,
                    "preferredDepartmentId": "invented-dept-id",  # Invalid -> cleared + unclear
                },
            }
        )
        return _dummy_response(200, {"message": {"content": content}})

    with patch("httpx.AsyncClient.post", new=mock_qwen_initial_post):
        r_ext_init = client.post(
            "/api/voice/extract",
            json={
                "transcript": "My name is Asha Shinde. Drinking water pipe leaking near Vazirabad road since 3 days.",
                "spokenLanguage": "en",
            },
        )
    assert r_ext_init.status_code == 200, r_ext_init.text
    init_data = r_ext_init.json()
    assert init_data["validated"] is False
    assert init_data["citizenFields"]["fullName"] == "Asha Shinde"
    assert init_data["citizenFields"]["mobileNumber"] is None
    assert set(init_data["missingFields"]) == {
        "mobileNumber",
        "residentialAddress",
        "subcategory",
        "area",
    }
    print("PASS 2A: Initial unregistered voice extraction validated & flagged missing mandatory fields")

    # 2B. Follow-up voice extraction: speaks ONLY missing fields (short transcript), MUST preserve valid description/name/city!
    async def mock_qwen_followup_post(self, url, **kwargs):
        req_payload = kwargs.get("json", {})
        user_msg = req_payload["messages"][1]["content"]
        assert "mobileNumber" in user_msg and "area" in user_msg
        # Simulate LLM even emitting an accidental title/name overwrite -> backend MUST preserve existing valid fields!
        content = json.dumps(
            {
                "citizen": {
                    "fullName": "Accidental Overwrite Name",
                    "mobileNumber": "+91 98765 43210",
                    "email": None,
                    "residentialAddress": "Plot 14, Vazirabad Road, Nanded",
                },
                "complaint": {
                    "title": None,
                    "description": None,  # Short follow-up transcript must NOT overwrite existing description!
                    "category": None,
                    "subcategory": "Pipeline Leakage",
                    "locationAddress": None,
                    "city": "Wrong City Should Be Ignored",
                    "area": "Vazirabad",
                    "wardNumber": None,
                    "durationOfProblem": None,
                    "affectedCount": None,
                    "preferredDepartmentId": "water-supply",
                },
            }
        )
        return _dummy_response(200, {"message": {"content": content}})

    with patch("httpx.AsyncClient.post", new=mock_qwen_followup_post):
        r_ext_followup = client.post(
            "/api/voice/extract",
            json={
                "transcript": "My mobile is 9876543210, I live at Plot 14 Vazirabad Road, area Vazirabad, subcategory Pipeline Leakage.",
                "spokenLanguage": "en",
                "existingCitizen": init_data["citizenFields"],
                "existingComplaint": init_data["complaintFields"],
                "targetFields": init_data["missingFields"],
            },
        )
    assert r_ext_followup.status_code == 200, r_ext_followup.text
    f_data = r_ext_followup.json()
    assert f_data["validated"] is True, f_data
    assert f_data["missingFields"] == []
    # Existing valid fields preserved!
    assert f_data["citizenFields"]["fullName"] == "Asha Shinde"
    assert f_data["complaintFields"]["description"] == init_data["complaintFields"]["description"]
    assert f_data["complaintFields"]["city"] == "Nanded"
    # Newly extracted missing fields populated & normalized!
    assert f_data["citizenFields"]["mobileNumber"] == "9876543210"
    assert f_data["citizenFields"]["residentialAddress"] == "Plot 14, Vazirabad Road, Nanded"
    assert f_data["complaintFields"]["subcategory"] == "Pipeline Leakage"
    assert f_data["complaintFields"]["area"] == "Vazirabad"
    print("PASS 2B: Follow-up extraction preserved existing valid fields & validated without optional email")

    # 2C. Explicit correction by voice (`overwriteFields`): replaces ONLY selected fields, preserves everything else!
    async def mock_qwen_correction_post(self, url, **kwargs):
        content = json.dumps(
            {
                "citizen": {
                    "fullName": "Ignored Name",
                    "mobileNumber": "9811122233",
                    "email": None,
                    "residentialAddress": None,
                },
                "complaint": {
                    "title": None,
                    "description": None,
                    "category": None,
                    "subcategory": None,
                    "locationAddress": None,
                    "city": "Pune",
                    "area": "Ignored Area",
                    "wardNumber": None,
                    "durationOfProblem": None,
                    "affectedCount": None,
                    "preferredDepartmentId": None,
                },
            }
        )
        return _dummy_response(200, {"message": {"content": content}})

    with patch("httpx.AsyncClient.post", new=mock_qwen_correction_post):
        r_ext_corr = client.post(
            "/api/voice/extract",
            json={
                "transcript": "Actually my mobile number is 9811122233 and city is Pune.",
                "spokenLanguage": "en",
                "existingCitizen": f_data["citizenFields"],
                "existingComplaint": f_data["complaintFields"],
                "targetFields": ["mobileNumber", "city"],
                "overwriteFields": ["mobileNumber", "city"],
            },
        )
    assert r_ext_corr.status_code == 200, r_ext_corr.text
    c_data = r_ext_corr.json()
    assert c_data["validated"] is True
    assert c_data["citizenFields"]["mobileNumber"] == "9811122233"
    assert c_data["complaintFields"]["city"] == "Pune"
    assert c_data["citizenFields"]["fullName"] == "Asha Shinde"
    assert c_data["complaintFields"]["area"] == "Vazirabad"
    print("PASS 2C: Explicit voice correction replaced targeted fields and preserved others")

    # 3. Authenticated citizen: citizenFields MUST remain null even if transcript mentions a name/mobile
    fake_user = User(
        user_id=uuid.uuid4(),
        full_name="Original DB Name",
        mobile_number="9800000001",
        address="Original DB Address",
        preferred_language="en",
        role="citizen",
        is_registered_account=True,
        is_mobile_verified=True,
        is_active=True,
    )
    fake_session = MagicMock(spec=AuthSession)
    app.dependency_overrides[get_optional_session_and_user] = lambda: (fake_session, fake_user)

    async def mock_qwen_auth_post(self, url, **kwargs):
        content = json.dumps(
            {
                "citizen": {
                    "fullName": "Transcript Name Should Never Return",
                    "mobileNumber": "9876543210",
                    "email": "override@example.com",
                    "residentialAddress": "Transcript Address",
                },
                "complaint": {
                    "title": "Streetlight out",
                    "description": "Streetlights in Shivaji Nagar have been off for 5 nights.",
                    "locationAddress": "Main Chowk, Shivaji Nagar",
                    "city": "Nanded",
                    "area": "Shivaji Nagar",
                    "durationOfProblem": "5 days",
                    "preferredDepartmentId": "electricity",
                },
            }
        )
        return _dummy_response(200, {"message": {"content": content}})

    with patch("httpx.AsyncClient.post", new=mock_qwen_auth_post):
        r_ext_auth = client.post(
            "/api/voice/extract",
            json={"transcript": "Streetlights in Shivaji Nagar have been off for 5 nights.", "spokenLanguage": "en"},
        )
    assert r_ext_auth.status_code == 200, r_ext_auth.text
    ext_a = r_ext_auth.json()
    assert ext_a["validated"] is True
    assert ext_a["missingFields"] == []
    assert ext_a["citizenFields"] == {
        "fullName": None,
        "mobileNumber": None,
        "email": None,
        "age": None,
        "gender": None,
        "residentialAddress": None,
    }
    assert ext_a["complaintFields"]["preferredDepartmentId"] == "electricity"
    print("PASS 3: Authenticated Qwen extraction never returns/overwrites citizen profile fields")

    app.dependency_overrides.clear()


def run_voice_upload_tests() -> None:
    import tempfile

    client = TestClient(app)
    tmp_root = Path(tempfile.gettempdir())

    def _leftover_voice_temps() -> list[Path]:
        return list(tmp_root.glob("jansetu_voice_*"))

    before_temps = set(_leftover_voice_temps())

    # 1. Valid WebM (with ;codecs=opus MIME parameter) and WAV uploads succeed
    webm_bytes = b"\x1a\x45\xdf\xa3" + b"\x00" * 128
    r_webm = client.post(
        "/api/voice/upload",
        files={"file": ("complaint.webm", webm_bytes, "audio/webm;codecs=opus")},
        data={"language": "mr"},
    )
    assert r_webm.status_code == 200, r_webm.text
    d_webm = r_webm.json()
    assert d_webm["success"] is True
    assert d_webm["filename"] == "complaint.webm"
    assert d_webm["contentType"] == "audio/webm"
    assert d_webm["sizeBytes"] == len(webm_bytes)
    assert d_webm["language"] == "mr"

    wav_bytes = b"RIFF\x24\x00\x00\x00WAVEfmt " + b"\x00" * 32
    r_wav = client.post(
        "/api/voice/upload",
        files={"file": ("sample.wav", wav_bytes, "audio/wav")},
        data={"language": "hi"},
    )
    assert r_wav.status_code == 200, r_wav.text
    assert r_wav.json()["sizeBytes"] == len(wav_bytes)
    assert set(_leftover_voice_temps()) == before_temps
    print("PASS UPLOAD 1: Valid WebM/WAV audio uploads succeeded with zero temp files left")

    # 2. Invalid extension and invalid MIME rejected (415)
    r_bad_ext = client.post(
        "/api/voice/upload",
        files={"file": ("notes.txt", b"hello", "audio/webm")},
        data={"language": "en"},
    )
    assert r_bad_ext.status_code == 415

    r_bad_mime = client.post(
        "/api/voice/upload",
        files={"file": ("complaint.webm", webm_bytes, "text/plain")},
        data={"language": "en"},
    )
    assert r_bad_mime.status_code == 415

    # 3. Spoofed audio content (invalid magic bytes) rejected (422)
    r_spoof = client.post(
        "/api/voice/upload",
        files={"file": ("evil.webm", b"<html><script>alert(1)</script></html>", "audio/webm")},
        data={"language": "en"},
    )
    assert r_spoof.status_code == 422

    # 4. Empty upload rejected (422)
    r_empty = client.post(
        "/api/voice/upload",
        files={"file": ("empty.webm", b"", "audio/webm")},
        data={"language": "en"},
    )
    assert r_empty.status_code == 422

    # 5. Oversized upload (> 10 MB) rejected during streaming (413)
    oversized = b"\x1a\x45\xdf\xa3" + (b"\x00" * (10 * 1024 * 1024 + 1024))
    r_big = client.post(
        "/api/voice/upload",
        files={"file": ("huge.webm", oversized, "audio/webm")},
        data={"language": "en"},
    )
    assert r_big.status_code == 413

    assert set(_leftover_voice_temps()) == before_temps
    print("PASS UPLOAD 2: Invalid type/content/empty/oversized rejected & zero temp files left")


if __name__ == "__main__":
    run_voice_pipeline_tests()
    run_voice_upload_tests()
    print("ALL VOICE REMOTE-AI & UPLOAD PIPELINE TESTS PASSED")
