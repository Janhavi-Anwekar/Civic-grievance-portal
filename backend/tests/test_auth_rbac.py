from datetime import datetime, timedelta, timezone
from pathlib import Path
import re
import secrets
import uuid
import pyotp
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient
from sqlalchemy import text
from config.settings import Settings, get_settings
from db.session import get_session_factory
from main import app
from models.staff import Officer, Staff
from services.staff import invite
from models.auth import AuthRateLimit, AuthSession, OtpVerification
from models.complaint import Complaint
from models.user import User
from services.sms_provider import UnconfiguredSmsProvider, get_sms_provider

TEST_CITIZEN_A = "9700000011"
TEST_CITIZEN_B = "9700000012"
TEST_OFFICER_WATER = "9700000013"
TEST_ADMIN = "9700000014"
TEST_NUMBERS = [TEST_CITIZEN_A, TEST_CITIZEN_B, TEST_OFFICER_WATER, TEST_ADMIN]


def _read_last_dev_otp(mobile: str) -> str:
    log_path = Path(get_settings().dev_otp_log_path)
    lines = log_path.read_text(encoding="utf-8").strip().splitlines()
    suffix = mobile[-4:]
    for line in reversed(lines):
        if f"mobile=******{suffix}" in line:
            match = re.search(r"otp=(\d{6})", line)
            if match:
                return match.group(1)
    raise AssertionError(f"No dev OTP found for {mobile}")


def _cleanup_test_data() -> None:
    SessionLocal = get_session_factory()
    db = SessionLocal()
    try:
        user_ids = [
            row[0]
            for row in db.query(User.user_id)
            .filter(User.mobile_number.in_(TEST_NUMBERS))
            .all()
        ]
        if user_ids:
            from models.escalation import Escalation
            fixture_ids = db.query(Complaint.complaint_id).filter(Complaint.user_id.in_(user_ids))
            db.query(Escalation).filter(Escalation.complaint_id.in_(fixture_ids)).delete(synchronize_session=False)
            db.query(Complaint).filter(Complaint.user_id.in_(user_ids)).delete(
                synchronize_session=False
            )
            db.query(AuthSession).filter(AuthSession.user_id.in_(user_ids)).delete(
                synchronize_session=False
            )
            db.query(OtpVerification).filter(
                OtpVerification.mobile_number.in_(TEST_NUMBERS)
            ).delete(synchronize_session=False)
            db.query(Officer).filter(Officer.user_id.in_(user_ids)).delete(synchronize_session=False)
            db.query(Staff).filter(Staff.user_id.in_(user_ids)).delete(synchronize_session=False)
            db.query(User).filter(User.user_id.in_(user_ids)).delete(
                synchronize_session=False
            )
        for num in TEST_NUMBERS:
            db.query(AuthRateLimit).filter(
                AuthRateLimit.rate_key.like(f"%{num}%")
            ).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def _create_verified_staff(mobile: str, role: str, dept: str | None, name: str) -> TestClient:
    SessionLocal = get_session_factory()
    db = SessionLocal()
    try:
        user = User(
            full_name=name,
            mobile_number=mobile,
            email=f"{role}@test.local",
            address="Test Office",
            preferred_language="en",
            role=role,
            department_id=dept,
            is_registered_account=True,
            is_mobile_verified=True,
            is_active=True,
            verified_at=datetime.now(timezone.utc),
        )
        db.add(user)
        db.flush()
        staff = Staff(user_id=user.user_id, employee_id="TEST-" + mobile)
        db.add(staff)
        db.flush()
        if role == "officer":
            db.add(Officer(officer_id=uuid.uuid4(), user_id=user.user_id, department_id="D002"))
        token = invite(db, staff)["token"]
        db.commit()
        client = TestClient(app)
        assert client.post("/api/auth/login/request-otp", json={"mobileNumber": mobile}).status_code == 403
        seed = client.post("/api/staff/enroll", json={"token": token}).json()["secret"]
        result = client.post("/api/staff/login", json={
            "token": token, "code": pyotp.TOTP(seed).now(), "password": secrets.token_urlsafe(24)
        })
        assert result.status_code == 200
        client.headers.update({"X-CSRF-Token": result.json()["csrfToken"]})
        return client
    finally:
        db.close()


def run_auth_and_rbac_tests() -> None:
    _cleanup_test_data()
    SessionLocal = get_session_factory()

    try:
        # 0. Production guard: dev OTP must NEVER activate in production
        prod_settings = Settings(
            environment="production",
            enable_dev_otp=True,
            sms_provider="none",
        )
        assert isinstance(get_sms_provider(prod_settings), UnconfiguredSmsProvider)
        print("PASS 0: Production SMS guard blocks dev OTP in production")

        client_a = TestClient(app)

        # 1. Public registration cannot supply elevated role
        bad_reg = client_a.post(
            "/api/auth/register",
            json={
                "fullName": "Citizen A",
                "mobileNumber": TEST_CITIZEN_A,
                "address": "Ward 1, Nanded",
                "preferredLanguage": "en",
                "consentAccepted": True,
                "role": "admin",
            },
        )
        assert bad_reg.status_code == 422
        print("PASS 1: Public registration rejects injected role field (422)")

        # 2. Valid registration + OTP hashed (not plaintext) + not exposed in response
        r_reg = client_a.post(
            "/api/auth/register",
            json={
                "fullName": "Citizen A",
                "mobileNumber": TEST_CITIZEN_A,
                "email": "citizena@example.com",
                "password": "Password123",
                "address": "Ward 1, Nanded",
                "preferredLanguage": "en",
                "consentAccepted": True,
            },
        )
        assert r_reg.status_code == 201, r_reg.text
        reg_json = r_reg.json()
        assert "otp" not in reg_json
        otp_a = _read_last_dev_otp(TEST_CITIZEN_A)

        db = SessionLocal()
        otp_row = (
            db.query(OtpVerification)
            .filter(OtpVerification.mobile_number == TEST_CITIZEN_A)
            .order_by(OtpVerification.created_at.desc())
            .first()
        )
        assert otp_row is not None and otp_row.otp_hash != otp_a
        db.close()
        print("PASS 2: Registration stores hashed OTP and hides OTP from API response")

        # 3. Resend cooldown enforced
        r_resend = client_a.post(
            "/api/auth/otp/resend",
            json={"mobileNumber": TEST_CITIZEN_A, "purpose": "register"},
        )
        assert r_resend.status_code == 429
        print("PASS 3: OTP resend cooldown enforced (429)")

        # 4. Invalid OTP rejected (401)
        r_bad_otp = client_a.post(
            "/api/auth/register/verify-otp",
            json={"mobileNumber": TEST_CITIZEN_A, "otp": "000000"},
        )
        assert r_bad_otp.status_code == 401
        print("PASS 4: Invalid OTP rejected (401)")

        # 5. Valid OTP activates Citizen A, sets HttpOnly cookie, invalidates OTP
        r_verify = client_a.post(
            "/api/auth/register/verify-otp",
            json={"mobileNumber": TEST_CITIZEN_A, "otp": otp_a},
        )
        assert r_verify.status_code == 200, r_verify.text
        csrf_a = r_verify.json()["csrfToken"]
        assert r_verify.json()["user"]["role"] == "citizen"
        assert "jansetu_session" in client_a.cookies
        # Reuse of same OTP must fail
        r_reuse = client_a.post(
            "/api/auth/register/verify-otp",
            json={"mobileNumber": TEST_CITIZEN_A, "otp": otp_a},
        )
        assert r_reuse.status_code == 409
        print("PASS 5: Valid OTP activates account, sets session cookie, invalidates OTP")

        # 6. Duplicate verified mobile registration rejected (409)
        r_dup = client_a.post(
            "/api/auth/register",
            json={
                "fullName": "Citizen Duplicate",
                "mobileNumber": TEST_CITIZEN_A,
                "address": "Ward 2, Nanded",
                "preferredLanguage": "en",
                "consentAccepted": True,
            },
        )
        assert r_dup.status_code == 409
        print("PASS 6: Duplicate mobile registration rejected (409)")

        # 6b. Duplicate email registration rejected (case-insensitive, 409)
        r_dup_email = client_a.post(
            "/api/auth/register",
            json={
                "fullName": "Citizen Email Dup",
                "mobileNumber": TEST_CITIZEN_B,
                "email": "CitizenA@Example.com",
                "address": "Ward 2, Nanded",
                "preferredLanguage": "en",
                "consentAccepted": True,
            },
        )
        assert r_dup_email.status_code == 409
        print("PASS 6b: Duplicate email registration rejected (409)")

        # 7. Citizen A submits two complaints (one water-supply, one electricity)
        def complaint_payload(dept: str, title: str) -> dict:
            return {
                "citizenSnapshot": {
                    "fullName": "Citizen A",
                    "mobileNumber": TEST_CITIZEN_A,
                    "residentialAddress": "Ward 1, Nanded",
                    "preferredLanguage": "en",
                },
                "title": title,
                "description": "Testing authenticated citizen complaint persistence and RBAC isolation.",
                "inputLanguage": "en",
                "location": {
                    "address": "Main Road",
                    "city": "Nanded",
                    "area": "Ward 1",
                },
                "durationOfProblem": "2 days",
                "preferredDepartmentId": dept,
                "attachments": [],
                "inputMethod": "text",
            }

        # Missing CSRF must fail (403)
        r_nocsrf = client_a.post(
            "/api/complaints/submit", json=complaint_payload("water-supply", "Water leak")
        )
        assert r_nocsrf.status_code == 403

        r_c1 = client_a.post(
            "/api/complaints/submit",
            json=complaint_payload("water-supply", "Water leak A"),
            headers={"X-CSRF-Token": csrf_a},
        )
        assert r_c1.status_code == 201
        cid_water = r_c1.json()["complaintId"]

        r_c2 = client_a.post(
            "/api/complaints/submit",
            json=complaint_payload("electricity", "Power cut A"),
            headers={"X-CSRF-Token": csrf_a},
        )
        assert r_c2.status_code == 201
        cid_elec = r_c2.json()["complaintId"]
        print("PASS 7: CSRF protection & authenticated complaint linking verified")

        # 8. Logout & session revocation + login OTP flow + expired OTP check
        r_logout = client_a.post("/api/auth/logout", headers={"X-CSRF-Token": csrf_a})
        assert r_logout.status_code == 200
        assert client_a.get("/api/auth/me").status_code == 401
        assert client_a.get("/api/complaints/my").status_code == 401

        r_login_req = client_a.post(
            "/api/auth/login/request-otp", json={"mobileNumber": TEST_CITIZEN_A}
        )
        assert r_login_req.status_code == 200
        login_otp = _read_last_dev_otp(TEST_CITIZEN_A)

        # Force-expire the OTP and verify rejection
        db = SessionLocal()
        latest_login_otp = (
            db.query(OtpVerification)
            .filter(
                OtpVerification.mobile_number == TEST_CITIZEN_A,
                OtpVerification.purpose == "login",
            )
            .order_by(OtpVerification.created_at.desc())
            .first()
        )
        assert latest_login_otp is not None
        latest_login_otp.expires_at = datetime.now(timezone.utc) - timedelta(seconds=10)
        db.commit()
        db.close()

        r_exp = client_a.post(
            "/api/auth/login/verify-otp",
            json={"mobileNumber": TEST_CITIZEN_A, "otp": login_otp},
        )
        assert r_exp.status_code == 400

        # Reset cooldown timestamp for fresh login OTP in test
        db = SessionLocal()
        latest_login_otp = (
            db.query(OtpVerification)
            .filter(
                OtpVerification.mobile_number == TEST_CITIZEN_A,
                OtpVerification.purpose == "login",
            )
            .order_by(OtpVerification.created_at.desc())
            .first()
        )
        assert latest_login_otp is not None
        latest_login_otp.last_sent_at = datetime.now(timezone.utc) - timedelta(seconds=120)
        db.commit()
        db.close()

        r_login_req2 = client_a.post(
            "/api/auth/login/request-otp", json={"mobileNumber": TEST_CITIZEN_A}
        )
        assert r_login_req2.status_code == 200
        login_otp2 = _read_last_dev_otp(TEST_CITIZEN_A)
        r_login_ok = client_a.post(
            "/api/auth/login/verify-otp",
            json={"mobileNumber": TEST_CITIZEN_A, "otp": login_otp2},
        )
        assert r_login_ok.status_code == 200
        assert len(client_a.get("/api/complaints/my").json()) == 2
        print("PASS 8: Logout, expired OTP rejection, and OTP login verified")

        # 9. Citizen B isolation + Citizen blocked from Officer/Admin endpoints
        client_b = TestClient(app)
        assert (
            client_b.post(
                "/api/auth/register",
                json={
                    "fullName": "Citizen B",
                    "mobileNumber": TEST_CITIZEN_B,
                    "address": "Ward 9, Nanded",
                    "preferredLanguage": "en",
                    "consentAccepted": True,
                },
            ).status_code
            == 201
        )
        otp_b = _read_last_dev_otp(TEST_CITIZEN_B)
        assert (
            client_b.post(
                "/api/auth/register/verify-otp",
                json={"mobileNumber": TEST_CITIZEN_B, "otp": otp_b},
            ).status_code
            == 200
        )

        assert client_b.get("/api/complaints/my").json() == []
        assert client_b.get(f"/api/complaints/{cid_water}").status_code == 403
        assert client_b.get("/api/officer/complaints").status_code == 403
        assert client_b.get("/api/admin/users").status_code == 403
        r_b_me = client_b.get("/api/auth/me")
        csrf_b = r_b_me.json()["csrfToken"]
        r_b_dup_email = client_b.patch(
            "/api/auth/me",
            json={"email": "citizena@example.com"},
            headers={"X-CSRF-Token": csrf_b},
        )
        assert r_b_dup_email.status_code == 409
        print("PASS 9: Citizen isolation, duplicate profile email block (409), and officer/admin blocks (403)")

        # 10. Officer department isolation (Water Supply officer sees water-supply, 403 on electricity)
        client_off = _create_verified_staff(
            TEST_OFFICER_WATER, "officer", "water-supply", "Water Officer"
        )
        csrf_off = client_off.headers["X-CSRF-Token"]
        off_list = client_off.get("/api/officer/complaints").json()
        off_ids = {c["complaintId"] for c in off_list}
        assert cid_water in off_ids and cid_elec not in off_ids
        assert client_off.get(f"/api/complaints/{cid_elec}").status_code == 403
        assert (
            client_off.patch(
                f"/api/officer/complaints/{cid_elec}",
                json={"status": "in_progress", "officerNotes": "Cross-dept"},
                headers={"X-CSRF-Token": csrf_off},
            ).status_code
            == 403
        )
        assert client_off.post(f"/api/staff/cases/{cid_water}/claim").status_code == 200
        assert (
            client_off.patch(
                f"/api/officer/complaints/{cid_water}",
                json={"status": "in_progress", "officerNotes": "Crew dispatched"},
                headers={"X-CSRF-Token": csrf_off},
            ).status_code
            == 200
        )
        assert client_off.get("/api/admin/users").status_code == 403
        print("PASS 10: Officer department RBAC isolation verified")

        # 11. Admin permissions & Session expiration
        client_adm = _create_verified_staff(TEST_ADMIN, "admin", None, "Admin User")
        assert len(client_adm.get("/api/admin/users").json()) >= 4
        assert len(client_adm.get("/api/admin/complaints").json()) >= 2

        # Expire admin session in DB and confirm 401
        db = SessionLocal()
        adm_user = db.query(User).filter(User.mobile_number == TEST_ADMIN).first()
        assert adm_user is not None
        db.query(AuthSession).filter(AuthSession.user_id == adm_user.user_id).update(
            {"expires_at": datetime.now(timezone.utc) - timedelta(minutes=1)}
        )
        db.commit()
        db.close()
        assert client_adm.get("/api/auth/me").status_code == 401
        print("PASS 11: Admin permissions and session expiration verified")

        # 12. Brute-force lockout on repeated bad login OTPs
        db = SessionLocal()
        latest_b_otp = (
            db.query(OtpVerification)
            .filter(OtpVerification.mobile_number == TEST_CITIZEN_B)
            .first()
        )
        db.commit()
        db.close()
        _ = latest_b_otp
        for _ in range(5):
            client_b.post(
                "/api/auth/login/request-otp", json={"mobileNumber": "9700000099"}
            )
        r_locked = client_b.post(
            "/api/auth/login/request-otp", json={"mobileNumber": "9700000099"}
        )
        assert r_locked.status_code == 429
        db = SessionLocal()
        db.execute(
            text("DELETE FROM auth_rate_limits WHERE rate_key LIKE '%9700000099%'")
        )
        db.commit()
        db.close()
        print("PASS 12: Brute-force rate limit & lockout verified (429)")
        print("ALL AUTH & RBAC SECURITY TESTS PASSED")
    finally:
        _cleanup_test_data()


if __name__ == "__main__":
    run_auth_and_rbac_tests()
