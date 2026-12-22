from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import httpx
from sqlalchemy import text
from db.session import get_session_factory
from models.auth import AuthRateLimit

NGINX_BASE = "http://localhost"
FRONTEND_ORIGIN = "http://localhost:5173"
TEST_RATE_IP = "198.51.100.77"
PII_FORBIDDEN_KEYS = {
    "userId",
    "fullName",
    "mobileNumber",
    "email",
    "address",
    "residentialAddress",
    "citizenSnapshot",
    "officerNotes",
    "description",
    "locationAddress",
}


def _get_existing_complaint_pair() -> tuple[str, str]:
    SessionLocal = get_session_factory()
    db = SessionLocal()
    try:
        row = db.execute(
            text(
                """
                SELECT c.complaint_id, u.mobile_number
                FROM complaints c
                JOIN users u ON c.user_id = u.user_id
                ORDER BY c.created_at ASC
                LIMIT 1
                """
            )
        ).fetchone()
        assert row is not None, "No existing complaints in PostgreSQL to test tracking."
        return str(row[0]), str(row[1])
    finally:
        db.close()


def _clear_test_rate_limit() -> None:
    SessionLocal = get_session_factory()
    db = SessionLocal()
    try:
        db.query(AuthRateLimit).filter(
            AuthRateLimit.rate_key.in_(
                [f"track:{TEST_RATE_IP}", "track:127.0.0.1", "track:testclient"]
            )
        ).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def run_tracking_tests() -> None:
    complaint_id, registered_mobile = _get_existing_complaint_pair()
    wrong_mobile = "9999999999" if registered_mobile != "9999999999" else "9888888888"

    _clear_test_rate_limit()
    try:
        with httpx.Client(
            base_url=NGINX_BASE,
            headers={"Origin": FRONTEND_ORIGIN, "X-Forwarded-For": TEST_RATE_IP},
            timeout=10.0,
        ) as client:
            # 1. Correct ID + correct registered mobile (logged-out, via Nginx)
            # Also verify normalization with +91 prefix and lowercase ID
            r_ok = client.post(
                "/api/complaints/track",
                json={
                    "complaintId": f"  {complaint_id.lower()}  ",
                    "mobileNumber": f"+91 {registered_mobile[:5]} {registered_mobile[5:]}",
                },
            )
            assert r_ok.status_code == 200, r_ok.text
            data_ok = r_ok.json()
            assert data_ok["complaintId"] == complaint_id
            assert set(data_ok.keys()) == {
                "complaintId",
                "departmentId",
                "status",
                "createdAt",
                "updatedAt",
                "statusSummary",
            }
            assert PII_FORBIDDEN_KEYS.isdisjoint(data_ok.keys())
            print(f"PASS 1: Public track via Nginx succeeded for {complaint_id} with zero PII")

            # 2. Correct ID + wrong mobile -> 404, identical generic message
            r_wrong_mob = client.post(
                "/api/complaints/track",
                json={"complaintId": complaint_id, "mobileNumber": wrong_mobile},
            )
            assert r_wrong_mob.status_code == 404

            # 3. Nonexistent complaint ID -> 404, identical generic message (no ID enumeration)
            r_missing_id = client.post(
                "/api/complaints/track",
                json={"complaintId": "CR-2026-00000000", "mobileNumber": wrong_mobile},
            )
            assert r_missing_id.status_code == 404
            assert r_wrong_mob.json()["detail"] == r_missing_id.json()["detail"]
            print("PASS 2 & 3: Wrong mobile and nonexistent ID return identical 404")

            # 4. Empty and malformed inputs -> 422
            for bad_body in (
                {"complaintId": "", "mobileNumber": ""},
                {"complaintId": "   ", "mobileNumber": registered_mobile},
                {"complaintId": complaint_id, "mobileNumber": "12345"},
                {"complaintId": complaint_id, "mobileNumber": "1234567890"},
                {"complaintId": "bad id!", "mobileNumber": registered_mobile},
            ):
                r_bad = client.post("/api/complaints/track", json=bad_body)
                assert r_bad.status_code == 422, f"Expected 422 for {bad_body}, got {r_bad.status_code}"
            print("PASS 4: Empty and malformed inputs rejected with HTTP 422")

            # 5. Rate limiting: 3 more failed attempts reach 5 total -> 6th blocked with 429
            for _ in range(3):
                client.post(
                    "/api/complaints/track",
                    json={"complaintId": complaint_id, "mobileNumber": wrong_mobile},
                )
            r_limited = client.post(
                "/api/complaints/track",
                json={"complaintId": complaint_id, "mobileNumber": registered_mobile},
            )
            assert r_limited.status_code == 429, f"Expected 429, got {r_limited.status_code}"
            print("PASS 5: Brute-force tracking rate limit enforced (429)")
    finally:
        _clear_test_rate_limit()


if __name__ == "__main__":
    run_tracking_tests()
