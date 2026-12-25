from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient
import httpx
from sqlalchemy import text
from db.session import get_session_factory
from main import app
from models.auth import AuthRateLimit

NGINX_BASE = "http://localhost"
FRONTEND_ORIGIN = "http://localhost:5173"
FAKE_SPOOF_IPS = [
    "203.0.113.10",
    "198.51.100.25, 8.8.8.8",
    "10.20.30.40",
    "172.16.0.99",
    "192.0.2.55",
    "198.51.100.250",
]
TEST_RATE_KEYS = [
    "track:127.0.0.1",
    "track:::1",
    "track:198.51.100.11",
    "track:198.51.100.12",
    "track:192.168.1.99",
    "track:10.0.0.1",
    "track:10.0.0.2",
    "track:203.0.113.10",
    "track:198.51.100.25",
    "track:10.20.30.40",
    "track:172.16.0.99",
    "track:192.0.2.55",
    "track:198.51.100.250",
    "track:testclient",
]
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


def _clear_test_rate_limits() -> None:
    SessionLocal = get_session_factory()
    db = SessionLocal()
    try:
        db.query(AuthRateLimit).filter(
            AuthRateLimit.rate_key.in_(TEST_RATE_KEYS)
        ).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def _get_rate_limit_record(rate_key: str) -> AuthRateLimit | None:
    SessionLocal = get_session_factory()
    db = SessionLocal()
    try:
        return (
            db.query(AuthRateLimit)
            .filter(AuthRateLimit.rate_key == rate_key)
            .first()
        )
    finally:
        db.close()


def run_tracking_tests() -> None:
    complaint_id, registered_mobile = _get_existing_complaint_pair()
    wrong_mobile = "9999999999" if registered_mobile != "9999999999" else "9888888888"

    _clear_test_rate_limits()
    try:
        with httpx.Client(
            base_url=NGINX_BASE,
            headers={"Origin": FRONTEND_ORIGIN},
            timeout=10.0,
        ) as client:
            # 1. Normal request through Nginx uses real client IP (127.0.0.1) & zero PII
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

            # 2. Wrong mobile and nonexistent ID return identical 404 (and record real client IP)
            r_wrong_mob = client.post(
                "/api/complaints/track",
                json={"complaintId": complaint_id, "mobileNumber": wrong_mobile},
            )
            assert r_wrong_mob.status_code == 404

            r_missing_id = client.post(
                "/api/complaints/track",
                json={"complaintId": "CR-2026-00000000", "mobileNumber": wrong_mobile},
            )
            assert r_missing_id.status_code == 404
            assert r_wrong_mob.json()["detail"] == r_missing_id.json()["detail"]
            real_limit = _get_rate_limit_record("track:127.0.0.1")
            assert real_limit is not None and real_limit.attempt_count == 2
            print("PASS 2 & 3: Wrong mobile and nonexistent ID return identical 404 under real IP 127.0.0.1")

            # 3. Empty and malformed inputs -> 422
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

            # 4. Spoofing X-Forwarded-For / X-Real-IP through Nginx MUST NOT bypass rate limit
            _clear_test_rate_limits()
            for idx in range(5):
                spoof_ip = FAKE_SPOOF_IPS[idx]
                r_spoof = client.post(
                    "/api/complaints/track",
                    headers={
                        "X-Forwarded-For": spoof_ip,
                        "X-Real-IP": spoof_ip.split(",")[0].strip(),
                    },
                    json={"complaintId": complaint_id, "mobileNumber": wrong_mobile},
                )
                assert r_spoof.status_code == 404, r_spoof.text

            # Verify none of the spoofed IPs created rate-limit buckets; all 5 counted on 127.0.0.1
            for spoof_ip in FAKE_SPOOF_IPS:
                first_ip = spoof_ip.split(",")[0].strip()
                assert _get_rate_limit_record(f"track:{first_ip}") is None
            real_limit = _get_rate_limit_record("track:127.0.0.1")
            assert real_limit is not None and real_limit.attempt_count == 5

            # 6th attempt with yet another fake X-Forwarded-For must be blocked with 429
            r_blocked = client.post(
                "/api/complaints/track",
                headers={
                    "X-Forwarded-For": FAKE_SPOOF_IPS[5],
                    "X-Real-IP": FAKE_SPOOF_IPS[5],
                },
                json={"complaintId": complaint_id, "mobileNumber": registered_mobile},
            )
            assert r_blocked.status_code == 429, f"Expected 429, got {r_blocked.status_code}"
            print("PASS 5: Fake X-Forwarded-For / X-Real-IP headers overwritten by Nginx; rate limit enforced (429)")

        # 5. Different legitimate client IPs forwarded by trusted proxy (127.0.0.1) are isolated
        _clear_test_rate_limits()
        trusted_proxy_client = TestClient(app, client=("127.0.0.1", 50000))
        for _ in range(5):
            r_ip1 = trusted_proxy_client.post(
                "/api/complaints/track",
                headers={"X-Forwarded-For": "198.51.100.11"},
                json={"complaintId": complaint_id, "mobileNumber": wrong_mobile},
            )
            assert r_ip1.status_code == 404
        # 198.51.100.11 is now locked (429)
        assert (
            trusted_proxy_client.post(
                "/api/complaints/track",
                headers={"X-Forwarded-For": "198.51.100.11"},
                json={"complaintId": complaint_id, "mobileNumber": registered_mobile},
            ).status_code
            == 429
        )
        # Legitimate different client 198.51.100.12 is NOT locked out
        assert (
            trusted_proxy_client.post(
                "/api/complaints/track",
                headers={"X-Forwarded-For": "198.51.100.12"},
                json={"complaintId": complaint_id, "mobileNumber": registered_mobile},
            ).status_code
            == 200
        )
        print("PASS 6: Different legitimate client IPs forwarded by trusted proxy are rate-limited separately")

        # 6. Direct requests to FastAPI from untrusted peer cannot spoof IP via forwarded headers
        _clear_test_rate_limits()
        untrusted_direct_client = TestClient(app, client=("192.168.1.99", 50000))
        for fake in ("10.0.0.1", "10.0.0.2", "10.0.0.1, 10.0.0.2", "10.0.0.3", "10.0.0.4"):
            r_direct = untrusted_direct_client.post(
                "/api/complaints/track",
                headers={"X-Forwarded-For": fake, "X-Real-IP": "10.0.0.2"},
                json={"complaintId": complaint_id, "mobileNumber": wrong_mobile},
            )
            assert r_direct.status_code == 404

        assert _get_rate_limit_record("track:10.0.0.1") is None
        assert _get_rate_limit_record("track:10.0.0.2") is None
        direct_limit = _get_rate_limit_record("track:192.168.1.99")
        assert direct_limit is not None and direct_limit.attempt_count == 5

        r_direct_blocked = untrusted_direct_client.post(
            "/api/complaints/track",
            headers={"X-Forwarded-For": "10.0.0.99", "X-Real-IP": "10.0.0.99"},
            json={"complaintId": complaint_id, "mobileNumber": registered_mobile},
        )
        assert r_direct_blocked.status_code == 429
        print("PASS 7: Direct requests to FastAPI from untrusted peers ignore forwarded headers and hit 429")
    finally:
        _clear_test_rate_limits()


if __name__ == "__main__":
    run_tracking_tests()
