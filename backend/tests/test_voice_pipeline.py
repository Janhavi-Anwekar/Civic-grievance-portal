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
        ai_base_url=None,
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
    print("PASS 1: Unconfigured remote GrievanceAI endpoints fail closed with HTTP 503")

    # 2. Configured remote GrievanceAI endpoints (mocked HTTP) for Unregistered Guest
    configured = Settings(
        ai_base_url="http://ai.test",
        postgres_password="test",
        auth_secret="x" * 32,
    )
    app.dependency_overrides[get_settings] = lambda: configured
    app.dependency_overrides[get_optional_session_and_user] = lambda: None

    water = {
        "category_id": "0007", "category": "Water Supply",
        "complaint_subcategory": "Pipeline Leakage",
        "responsible_department_id": "D002",
        "responsible_department": "Water Supply Department",
    }
    power = {
        "category_id": "CAT-005", "category": "Electricity",
        "complaint_subcategory": "Power outage",
        "responsible_department_id": "D005",
        "responsible_department": "Electricity Distribution Department",
    }
    validation = {"department_source": "csv_master", "valid": True}

    async def mock_voice_post(self, url, **kwargs):
        assert url == "http://ai.test/api/voice-grievance"
        assert set(kwargs["files"]) == {"audio"}
        return _dummy_response(
            200,
            {"ok": True, "raw_transcription": "Drinking water pipe leak at Vazirabad Nanded since 3 days", "validation": validation,
             "grievance": {**water, "classification_status": "classified", "citizen_name": "Test Citizen"}},
        )

    with patch("httpx.AsyncClient.post", new=mock_voice_post):
        r_tr = client.post(
            "/api/voice/transcribe",
            files={"file": ("audio.webm", b"\x1a\x45\xdf\xa3WEBM_BYTES", "audio/webm")},
            data={"language": "en"},
        )
    assert r_tr.status_code == 200, r_tr.text
    assert r_tr.json()["transcript"].startswith("Drinking water pipe leak")

    initial = r_tr.json()["extraction"]
    assert initial["grievance"] == water
    assert initial["complaintFields"]["officialDepartmentId"] == "D002"

    def extract(classification, **context):
        response = _dummy_response(200, {
            "ok": True, "validation": validation,
            "grievance": {"classification_status": "classified", **classification},
        })
        with patch("httpx.AsyncClient.post", return_value=response):
            result = client.post("/api/voice/extract", json={
                "transcript": "Correction to the reported issue.", **context,
            })
        assert result.status_code == 200, result.text
        return result.json()

    assert extract(water)["grievance"] == water
    manual = extract(power, existingComplaint={"preferredDepartmentId": "pwd"})
    assert manual["complaintFields"]["preferredDepartmentId"] == "pwd"
    for partial in ({"category": "Unknown"}, {"category_id": None, "responsible_department_id": None}):
        result = extract(partial)
        assert result["grievance"]["category_id"] is None
        assert result["grievance"]["responsible_department_id"] is None
        assert result["complaintFields"]["officialDepartmentId"] is None
    assert extract({**water, "category_id": 42})["grievance"]["category_id"] == 42
    prior = {"existingComplaint": initial["complaintFields"], "previousText": "Water pipe leak."}
    for correction in ({}, {"targetFields": ["category"], "overwriteFields": ["category"]}):
        corrected = extract(power, **prior, **correction)
        assert corrected["grievance"] == power
        fields = corrected["complaintFields"]
        assert (fields["category"], fields["subcategory"]) == ("Electricity", "Power outage")
        assert (fields["preferredDepartmentId"], fields["officialDepartmentId"]) == ("electricity", "D005")
    unresolved = extract({**power, "responsible_department_id": None}, **prior, overwriteFields=["description"])
    assert unresolved["complaintFields"]["officialDepartmentId"] is None
    assert "preferredDepartmentId" in unresolved["updatedFields"]
    assert extract(power, **prior, overwriteFields=["mobileNumber"])["complaintFields"]["officialDepartmentId"] == "D002"
    print("PASS classification serialization, nullable IDs, follow-up and correction routing")

    # Verify Hindi & Marathi spoken languages are forwarded explicitly to Whisper
    for lang_code in ("hi", "mr"):
        async def mock_lang_whisper(self, url, **kwargs):
            assert kwargs.get("data", {}).get("language") == lang_code
            return _dummy_response(
                200,
                {"ok": True, "raw_transcription": f"Sample {lang_code} grievance transcript", "grievance": {"city": "Nanded"}},
            )

        with patch("httpx.AsyncClient.post", new=mock_lang_whisper):
            r_lang = client.post(
                "/api/voice/transcribe",
                files={"file": ("audio.webm", b"\x1a\x45\xdf\xa3WEBM_BYTES", "audio/webm")},
                data={"language": lang_code},
            )
        assert r_lang.status_code == 200, r_lang.text
        assert r_lang.json()["detectedLanguage"] == lang_code

    # 2A. Initial extraction: partial citizen & complaint details; optional email omitted/unclear shouldn't hide missing mandatory fields
    async def mock_extract_initial_post(self, url, **kwargs):
        return _dummy_response(200, {
            "ok": True,
            "validation": {"department_source": "csv_master", "valid": True},
            "grievance": {
                "citizen_name": 'Asha Shinde',
                "phone_number": '12345',
                "problem_summary": 'Water leak near Vazirabad',
                "complaint_description": 'Drinking water pipe leaking near Vazirabad road since 3 days.',
                "category": 'Water Supply',
                "complete_location": 'Opposite Vazirabad Bus Stop',
                "city": 'Nanded',
                "ward_number": 'Ward 4',
                "duration": '3 days',
                "affected_people": 20,
                "responsible_department_id": 'invented-dept-id',
            },
        })

    with patch("httpx.AsyncClient.post", new=mock_extract_initial_post):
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
    }
    print("PASS 2A: Initial unregistered voice extraction validated & flagged missing mandatory fields")

    # 2B. Follow-up voice extraction: speaks ONLY missing fields (short transcript), MUST preserve valid description/name/city!
    async def mock_extract_followup_post(self, url, **kwargs):
        req_payload = kwargs.get("json", {})
        assert url == "http://ai.test/api/extract-grievance"
        assert set(req_payload) == {"text", "language", "previous_text"}
        # Simulate LLM even emitting an accidental title/name overwrite -> backend MUST preserve existing valid fields!
        return _dummy_response(200, {
            "ok": True,
            "validation": {"department_source": "csv_master", "valid": True},
            "grievance": {
                "citizen_name": 'Accidental Overwrite Name',
                "phone_number": '+91 98765 43210',
                "residential_address": 'Plot 14, Vazirabad Road, Nanded',
                "complaint_subcategory": 'Pipeline Leakage',
                "city": 'Wrong City Should Be Ignored',
                "area": 'Vazirabad',
                "responsible_department_id": 'water-supply',
            },
        })

    with patch("httpx.AsyncClient.post", new=mock_extract_followup_post):
        r_ext_followup = client.post(
            "/api/voice/extract",
            json={
                "transcript": "My mobile is 9876543210, the problem is in Vazirabad.",
                "spokenLanguage": "en",
                "existingCitizen": init_data["citizenFields"],
                "previousText": init_data["complaintFields"]["description"],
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
    assert "residentialAddress" not in f_data["citizenFields"]
    assert f_data["complaintFields"]["category"] == "Water Supply"
    assert f_data["complaintFields"]["subcategory"] is None
    assert f_data["complaintFields"]["area"] is None
    print("PASS 2B: Follow-up extraction preserved existing valid fields & validated without optional email")

    # 2C. Explicit correction by voice (`overwriteFields`): replaces ONLY selected fields, preserves everything else!
    async def mock_extract_correction_post(self, url, **kwargs):
        return _dummy_response(200, {
            "ok": True,
            "validation": {"department_source": "csv_master", "valid": True},
            "grievance": {
                "citizen_name": 'Ignored Name',
                "phone_number": '9811122233',
                "city": 'Pune',
                "area": 'Ignored Area',
            },
        })

    with patch("httpx.AsyncClient.post", new=mock_extract_correction_post):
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
    assert c_data["complaintFields"]["area"] is None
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

    async def mock_extract_auth_post(self, url, **kwargs):
        return _dummy_response(200, {
            "ok": True,
            "validation": {"department_source": "csv_master", "valid": True},
            "grievance": {
                "citizen_name": 'Transcript Name Should Never Return',
                "phone_number": '9876543210',
                "email": 'override@example.com',
                "residential_address": 'Transcript Address',
                "problem_summary": 'Streetlight out',
                "complaint_description": 'Streetlights in Shivaji Nagar have been off for 5 nights.',
                "complete_location": 'Main Chowk, Shivaji Nagar',
                "duration": '5 days',
                "responsible_department_id": 'D005',
                "responsible_department": 'Electricity Distribution Department',
                "classification_status": 'classified',
            },
        })

    with patch("httpx.AsyncClient.post", new=mock_extract_auth_post):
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

    # 5. Oversized upload (> 15 MB) rejected during streaming (413)
    oversized = b"\x1a\x45\xdf\xa3" + (b"\x00" * (15 * 1024 * 1024 + 1024))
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
