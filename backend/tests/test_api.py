import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def valid_payload() -> dict:
    return {
        "citizenSnapshot": {
            "fullName": "Aarav Deshmukh",
            "mobileNumber": "9800000001",
            "email": "citizen@example.com",
            "age": 34,
            "gender": "male",
            "residentialAddress": "Flat 204, Sahyadri Colony, Ward 12, Nanded",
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


def test_health_endpoint() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert "timestamp" in data


def test_valid_complaint_submission_hides_personal_info() -> None:
    res = client.post("/api/complaints/submit", json=valid_payload())
    assert res.status_code == 201
    data = res.json()
    assert data["success"] is True
    assert data["complaintId"].startswith("CR-")
    assert data["status"] == "submitted"
    assert data["departmentId"] == "water-supply"
    assert "citizenSnapshot" not in data
    assert "mobileNumber" not in data
    assert "residentialAddress" not in data
    assert "email" not in data


def test_missing_required_fields() -> None:
    payload = valid_payload()
    del payload["location"]["city"]
    del payload["citizenSnapshot"]["fullName"]
    res = client.post("/api/complaints/submit", json=payload)
    assert res.status_code == 422


def test_invalid_phone_number() -> None:
    payload = valid_payload()
    payload["citizenSnapshot"]["mobileNumber"] = "12345"
    res = client.post("/api/complaints/submit", json=payload)
    assert res.status_code == 422


def test_invalid_email() -> None:
    payload = valid_payload()
    payload["citizenSnapshot"]["email"] = "not-an-email"
    res = client.post("/api/complaints/submit", json=payload)
    assert res.status_code == 422


def test_empty_complaint_description() -> None:
    payload = valid_payload()
    payload["description"] = "   "
    res = client.post("/api/complaints/submit", json=payload)
    assert res.status_code == 422


def test_excessively_long_description() -> None:
    payload = valid_payload()
    payload["description"] = "A" * 3500
    res = client.post("/api/complaints/submit", json=payload)
    assert res.status_code == 422


if __name__ == "__main__":
    test_health_endpoint()
    test_valid_complaint_submission_hides_personal_info()
    test_missing_required_fields()
    test_invalid_phone_number()
    test_invalid_email()
    test_empty_complaint_description()
    test_excessively_long_description()
    print("ALL FASTAPI BACKEND TESTS PASSED")
