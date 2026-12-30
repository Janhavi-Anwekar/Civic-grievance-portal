import sys
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

import httpx
from fastapi import HTTPException

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from config.settings import Settings
from schemas.voice import VoiceExtractRequest
from services import grievance_ai_adapter as ai


class AdapterTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.settings = Settings(_env_file=None, ai_base_url="http://ai.test",
                                 ai_api_key="synthetic-test-key")
        self.payload = VoiceExtractRequest(transcript="A water pipe is leaking.",
                                           previousText="The street is flooded.")
        self.data = {
            "ok": True,
            "validation": {"valid": True, "department_source": "csv_master"},
            "grievance": {
                "responsible_department_id": "D002",
                "responsible_department": "Water Supply Department",
                "classification_status": "classified",
                "category": "Water Supply",
                "complaint_subcategory": "Pipeline leakage",
                "citizen_name": "Test Citizen",
                "phone_number": "9876543210",
                "complete_location": "Near the main gate, Nanded",
                "location_landmark": "Main gate",
                "affected_people": "About 25 people",
            },
        }

    def test_department_requires_matching_name_and_id(self):
        g, v = self.data["grievance"], self.data["validation"]
        self.assertEqual(ai.resolve_department_slug(g, v), "water-supply")
        for changes in ({"responsible_department_id": "D009"},
                        {"responsible_department": "Sanitation Department"},
                        {"classification_status": "unresolved"}):
            self.assertIsNone(ai.resolve_department_slug({**g, **changes}, v))
        self.assertIsNone(ai.resolve_department_slug(g, {}))

    async def test_request_privacy_and_mapping(self):
        async def respond(client, url, **kwargs):
            self.assertEqual(url, "http://ai.test/api/extract-grievance")
            self.assertEqual(client.headers["X-API-Key"], "synthetic-test-key")
            self.assertEqual(kwargs["json"], {"text": self.payload.transcript,
                                               "previous_text": self.payload.previousText,
                                               "language": "en"})
            return httpx.Response(200, json=self.data)

        with patch.object(httpx.AsyncClient, "post", respond):
            result = await ai.extract_text_grievance(self.payload, True, self.settings)
        self.assertFalse(any(result.citizenFields.model_dump().values()))
        self.assertEqual(result.complaintFields.affectedCount, 25)
        self.assertEqual(result.complaintFields.subcategory, "Pipeline leakage")
        self.assertNotIn("area", result.missingFields)
        self.assertEqual(result.complaintFields.officialDepartmentId, "D002")
        self.assertNotIn("city", result.missingFields)
        self.assertEqual(result.complaintFields.locationAddress, "Near the main gate, Nanded")

    async def test_text_review_routing(self):
        from unittest.mock import Mock
        from models.category import Category
        from models.department import Department
        from schemas.complaint import TextClassificationRequest
        from services.complaint_service import classify_text

        self.data["grievance"]["category_id"] = "C003"
        db = Mock()
        row = Category(category_id="C003", category="Water Supply", subcategory="Pipeline leakage",
                       responsible_department_id="D002", responsible_department="Water Supply Department")
        dept = Department(department_id="D002", department_name=row.responsible_department)
        db.get.side_effect = lambda cls, key: {(Category, "C003"): row, (Department, "D002"): dept}.get((cls, key))
        for language in ("en", "hi", "mr"):
            payload = TextClassificationRequest(description=self.payload.transcript, inputLanguage=language)
            with patch.object(ai, "_request", return_value=self.data) as request:
                result = await classify_text(db, payload, self.settings)
                request.assert_awaited_once_with(self.settings, "/api/extract-grievance",
                                                 json={"text": payload.description, "language": language})
                self.assertEqual(result.model_dump(exclude_none=True), dict(categoryId="C003", category="Water Supply",
                    subcategory="Pipeline leakage", preferredDepartmentId="water-supply", officialDepartmentId="D002"))
        for change in ({"category_id": None}, {"category_id": "C999"}, {"category": "Roads"},
                       {"responsible_department_id": "D003"}, {"classification_status": "unresolved"}):
            reply = {**self.data, "grievance": {**self.data["grievance"], **change}}
            with patch.object(ai, "_request", return_value=reply):
                self.assertIsNone(await classify_text(db, payload, self.settings))
        for status in (502, 503, 504):
            with patch.object(ai, "_request", side_effect=HTTPException(status)):
                self.assertIsNone(await classify_text(db, payload, self.settings))

    async def test_single_audio_request(self):
        from io import BytesIO
        from fastapi import UploadFile
        from starlette.datastructures import Headers

        self.settings.ai_api_key = None
        self.data["raw_transcription"] = self.payload.transcript
        audio = UploadFile(BytesIO(b"RIFF0000WAVEdata"), filename="sample.wav",
                           headers=Headers({"content-type": "audio/wav"}))
        calls = []

        async def respond(client, url, **kwargs):
            calls.append(url)
            self.assertNotIn("X-API-Key", client.headers)
            self.assertEqual(set(kwargs["files"]), {"audio"})
            self.assertEqual(kwargs["data"], {"language": "mr"})
            return httpx.Response(200, json=self.data)

        with patch.object(httpx.AsyncClient, "post", respond):
            result = await ai.process_voice_grievance(audio, "mr", ai.VoiceContext(),
                                                      True, self.settings)
        self.assertEqual(calls, ["http://ai.test/api/voice-grievance"])
        self.assertEqual(result.transcript, self.payload.transcript)
        self.assertEqual(result.extraction.complaintFields.preferredDepartmentId, "water-supply")
        self.assertIsNone(result.extraction.citizenFields.fullName)

    async def test_failures_are_sanitized_without_retries(self):
        for failure, status in [
            (httpx.ConnectError("private"), 503), (httpx.ConnectTimeout("private"), 503),
            (httpx.ReadTimeout("private"), 504), (httpx.Response(200, text="private"), 502),
            (httpx.Response(200, json={"ok": True, "grievance": {}}), 502),
            (httpx.Response(401, text="private"), 502),
        ]:
            with self.subTest(status=status):
                post = AsyncMock(side_effect=[failure])
                with patch.object(httpx.AsyncClient, "post", post), self.assertRaises(HTTPException) as error:
                    await ai.extract_text_grievance(self.payload, False, self.settings)
                self.assertEqual(error.exception.status_code, status)
                self.assertNotIn("private", error.exception.detail)
                post.assert_awaited_once()


if __name__ == "__main__":
    unittest.main()
