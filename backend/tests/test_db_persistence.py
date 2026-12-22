import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import httpx
from sqlalchemy import text
from db.session import get_engine

NGINX_BASE = "http://localhost"
FRONTEND_ORIGIN = "http://localhost:5173"


def verify_postgres_persistence() -> None:
    payload = {
        "citizenSnapshot": {
            "fullName": "Aarav Deshmukh",
            "mobileNumber": "9800000001",
            "email": "citizen@example.com",
            "age": 34,
            "gender": "male",
            "residentialAddress": "Flat 204, Sahyadri Colony, Ward 12, Nanded",
            "preferredLanguage": "en",
        },
        "title": "PostgreSQL persistence verification complaint",
        "description": "Testing full PostgreSQL persistence through Nginx and FastAPI.",
        "inputLanguage": "en",
        "location": {
            "address": "Near Sahyadri Colony Main Gate",
            "city": "Nanded",
            "area": "Sahyadri Colony",
            "wardNumber": "Ward 12",
        },
        "durationOfProblem": "3 days",
        "affectedCount": 12,
        "preferredDepartmentId": "water-supply",
        "attachments": [{"id": "att-1", "name": "leakage.jpg", "sizeLabel": "240 KB"}],
        "inputMethod": "text",
    }

    health = httpx.get(f"{NGINX_BASE}/health")
    assert health.status_code == 200
    assert health.json()["database"] == "connected", health.json()

    res = httpx.post(
        f"{NGINX_BASE}/api/complaints/submit",
        json=payload,
        headers={"Origin": FRONTEND_ORIGIN},
    )
    assert res.status_code == 201, res.text
    body = res.json()
    complaint_id = body["complaintId"]
    assert "citizenSnapshot" not in body

    engine = get_engine()
    with engine.connect() as conn:
        row = conn.execute(
            text(
                """
                SELECT c.complaint_id, c.status, c.title, c.category, u.user_id, u.full_name
                FROM complaints c
                JOIN users u ON c.user_id = u.user_id
                WHERE c.complaint_id = :cid
                """
            ),
            {"cid": complaint_id},
        ).fetchone()

    assert row is not None, f"Complaint {complaint_id} not found in PostgreSQL!"
    assert row[0] == complaint_id
    assert row[1] == "submitted"
    assert row[3] is None
    assert row[5] == "Aarav Deshmukh"
    print(f"POSTGRES PERSISTENCE VERIFIED: {complaint_id} linked to user_id={row[4]}")


if __name__ == "__main__":
    verify_postgres_persistence()
