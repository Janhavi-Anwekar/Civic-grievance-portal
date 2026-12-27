import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError
from api.dependencies import require_csrf
from db.session import get_db
from main import app
from models.user import User


def valid_payload() -> dict:
    return {
        "citizenSnapshot": {
            "fullName": "Aarav Deshmukh",
            "mobileNumber": "9800000001",
            "email": "citizen@example.com",
            "age": 34,
            "gender": "male",
            "preferredLanguage": "en",
        },
        "title": "Water pipeline leakage near colony gate",
        "description": "Drinking water has been leaking heavily from the main pipeline for 3 days.",
        "inputLanguage": "en",
        "location": {
            "address": "Near Sahyadri Colony Main Gate",
            "city": "Nanded",
            "area": "Sahyadri Colony",
            "wardNumber": "Ward 12",
        },
        "durationOfProblem": "3 days",
        "affectedCount": 45,
        "preferredDepartmentId": "water-supply",
        "attachments": [
            {
                "id": "att-1",
                "name": "leakage.jpg",
                "sizeLabel": "240 KB",
            }
        ],
        "inputMethod": "text",
    }


def _mock_db_success():
    db = MagicMock()

    def refresh_side_effect(obj):
        if getattr(obj, "created_at", None) is None:
            from datetime import datetime, timezone

            obj.created_at = datetime.now(timezone.utc)

    db.refresh.side_effect = refresh_side_effect
    yield db


def _mock_db_failure():
    db = MagicMock()
    db.commit.side_effect = OperationalError("SELECT 1", {}, Exception("DB down"))
    yield db


def _mock_user() -> User:
    import uuid
    return User(
        user_id=uuid.uuid4(),
        full_name="Aarav Deshmukh",
        mobile_number="9800000001",
        email="citizen@example.com",
        address="Flat 204, Sahyadri Colony, Ward 12, Nanded",
        preferred_language="en",
        role="citizen",
        is_registered_account=True,
        is_mobile_verified=True,
        is_active=True,
    )


def test_validation_and_persistence_mocked() -> None:
    user = _mock_user()
    app.dependency_overrides[get_db] = _mock_db_success
    client = TestClient(app)

    # Unauthenticated /api/complaints/submit must be rejected (must use guest OTP flow)
    assert client.post("/api/complaints/submit", json=valid_payload()).status_code == 401

    app.dependency_overrides[require_csrf] = lambda: user

    # Valid authenticated submission
    res = client.post("/api/complaints/submit", json=valid_payload())
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["success"] is True
    assert data["complaintId"].startswith("CR-")
    assert data["status"] == "submitted"
    assert "citizenSnapshot" not in data
    assert "mobileNumber" not in data
    assert "residentialAddress" not in data
    assert "email" not in data

    # Missing required fields (complaint address) -> 422
    p_missing = valid_payload()
    del p_missing["location"]["address"]
    assert client.post("/api/complaints/submit", json=p_missing).status_code == 422

    # Guest initiation validation: missing name, invalid phone, invalid email -> 422
    p_guest_missing = valid_payload()
    p_guest_missing["idempotencyKey"] = "idem-test-123456"
    del p_guest_missing["citizenSnapshot"]["fullName"]
    assert client.post("/api/complaints/guest/initiate", json=p_guest_missing).status_code == 422

    for method in ("voice", "text"):
        draft = {**valid_payload(), "inputMethod": method, "idempotencyKey": "idem-test-123456"}
        del draft["location"]["address"]
        assert client.post("/api/complaints/guest/initiate", json=draft).status_code == 422

    # Invalid phone
    p_phone = valid_payload()
    p_phone["idempotencyKey"] = "idem-test-123456"
    p_phone["citizenSnapshot"]["mobileNumber"] = "1234567890"
    assert client.post("/api/complaints/guest/initiate", json=p_phone).status_code == 422

    # Invalid email
    p_email = valid_payload()
    p_email["idempotencyKey"] = "idem-test-123456"
    p_email["category"] = "Water Supply"
    p_email["subcategory"] = "Pipeline Leakage"
    p_email["citizenSnapshot"]["email"] = "not-an-email"
    assert client.post("/api/complaints/guest/initiate", json=p_email).status_code == 422

    # Validate guest input without sending OTPs or writing pending submissions.
    with patch("api.complaints.complaint_service.initiate_guest_complaint_submission") as initiate:
        initiate.return_value = {
            "submissionToken": "test", "expiresInSeconds": 300,
            "resendCooldownSeconds": 60, "deliveryMode": "dev_local_file", "message": "OK",
        }
        for fields in ({}, {"category": "Water Supply"}, {"subcategory": "Pipeline Leakage"},
                       {"category": "Water Supply", "subcategory": "Pipeline Leakage"},
                       {"category": None, "subcategory": None}):
            payload = {**valid_payload(), "idempotencyKey": "idem-test-123456", **fields}
            payload["location"] = {"address": "Main Gate, Nanded"}
            response = client.post("/api/complaints/guest/initiate", json=payload)
            assert response.status_code == 200, response.text
            submitted = initiate.call_args.args[2]
            assert submitted.category == fields.get("category")
            assert submitted.subcategory == fields.get("subcategory")

    # Empty description
    p_empty = valid_payload()
    p_empty["description"] = "   "
    assert client.post("/api/complaints/submit", json=p_empty).status_code == 422

    # Excessively long description
    p_long = valid_payload()
    p_long["description"] = "A" * 3500
    assert client.post("/api/complaints/submit", json=p_long).status_code == 422

    # DB failure returns 503 and rolls back
    app.dependency_overrides[get_db] = _mock_db_failure
    res_fail = client.post("/api/complaints/submit", json=valid_payload())
    assert res_fail.status_code == 503
    assert "Database storage is currently unavailable" in res_fail.json()["detail"]

    app.dependency_overrides.clear()


if __name__ == "__main__":
    test_validation_and_persistence_mocked()
    print("ALL FASTAPI UNIT TESTS PASSED")
