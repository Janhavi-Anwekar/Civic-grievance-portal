from pathlib import Path
import re
import sys
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import httpx
from config.settings import get_settings
from db.session import get_session_factory
from models.auth import AuthRateLimit, AuthSession, OtpVerification
from models.complaint import Complaint
from models.pending_submission import PendingComplaintSubmission
from models.user import User

NGINX_BASE = "http://localhost"
FRONTEND_ORIGIN = "http://localhost:5173"
MOB_LOGGED_IN = "9711110001"
MOB_UNREGISTERED = "9711110002"
ALL_MOBILES = [MOB_LOGGED_IN, MOB_UNREGISTERED]


def _read_latest_otp(mobile: str, purpose: str) -> str:
    log_path = Path(get_settings().dev_otp_log_path)
    lines = log_path.read_text(encoding="utf-8").splitlines()
    suffix = mobile[-4:]
    pattern = re.compile(rf"purpose={re.escape(purpose)}\s+mobile=\*+{suffix}\s+otp=(\d{{6}})")
    for line in reversed(lines):
        m = pattern.search(line)
        if m:
            return m.group(1)
    raise AssertionError(f"OTP not found for {mobile} ({purpose})")


def _cleanup() -> None:
    SessionLocal = get_session_factory()
    db = SessionLocal()
    try:
        user_ids = [
            row[0]
            for row in db.query(User.user_id)
            .filter(User.mobile_number.in_(ALL_MOBILES))
            .all()
        ]
        if user_ids:
            db.query(Complaint).filter(Complaint.user_id.in_(user_ids)).delete(
                synchronize_session=False
            )
            db.query(AuthSession).filter(AuthSession.user_id.in_(user_ids)).delete(
                synchronize_session=False
            )
        db.query(PendingComplaintSubmission).filter(
            PendingComplaintSubmission.mobile_number.in_(ALL_MOBILES)
        ).delete(synchronize_session=False)
        db.query(OtpVerification).filter(
            OtpVerification.mobile_number.in_(ALL_MOBILES)
        ).delete(synchronize_session=False)
        if user_ids:
            db.query(User).filter(User.user_id.in_(user_ids)).delete(
                synchronize_session=False
            )
        rate_keys = (
            [f"otp_verify:complaint_submit:{m}" for m in ALL_MOBILES]
            + [f"otp_verify:register:{m}" for m in ALL_MOBILES]
            + ["track:127.0.0.1", "track:198.51.100.88"]
        )
        db.query(AuthRateLimit).filter(AuthRateLimit.rate_key.in_(rate_keys)).delete(
            synchronize_session=False
        )
        db.commit()
    finally:
        db.close()


def run_e2e() -> None:
    _cleanup()
    SessionLocal = get_session_factory()

    try:
        # Scenario A: Logged-in citizen via Nginx (no citizenSnapshot needed, no OTP)
        with httpx.Client(
            base_url=NGINX_BASE,
            headers={"Origin": FRONTEND_ORIGIN, "X-Forwarded-For": "198.51.100.88"},
            timeout=10.0,
        ) as auth_client:
            r_health = auth_client.get("/health")
            assert r_health.status_code == 200 and r_health.json()["database"] == "connected"

            r_reg = auth_client.post(
                "/api/auth/register",
                json={
                    "fullName": "E2E Citizen One",
                    "mobileNumber": MOB_LOGGED_IN,
                    "email": "e2e.one@example.com",
                    "address": "Original Home Address, Nanded",
                    "preferredLanguage": "mr",
                    "consentAccepted": True,
                },
            )
            assert r_reg.status_code == 201, r_reg.text
            otp_reg = _read_latest_otp(MOB_LOGGED_IN, "register")
            r_ver = auth_client.post(
                "/api/auth/register/verify-otp",
                json={"mobileNumber": MOB_LOGGED_IN, "otp": otp_reg},
            )
            assert r_ver.status_code == 200, r_ver.text
            csrf = r_ver.json()["csrfToken"]
            user_id_a = r_ver.json()["user"]["userId"]

            r_sub_a = auth_client.post(
                "/api/complaints/submit",
                headers={"X-CSRF-Token": csrf},
                json={
                    "title": "Nginx Scenario A Complaint",
                    "category": "Roads",
                    "subcategory": "Potholes",
                    "description": "Large pothole near bus depot causing traffic disruption.",
                    "inputLanguage": "en",
                    "location": {
                        "address": "Bus Depot Main Gate",
                        "city": "Nanded",
                        "area": "Shivaji Nagar",
                        "wardNumber": "Ward 5",
                    },
                    "durationOfProblem": "1 week",
                    "preferredDepartmentId": "public-works",
                    "attachments": [],
                    "inputMethod": "text",
                    "idempotencyKey": f"e2e-a-{uuid.uuid4().hex[:10]}",
                },
            )
            assert r_sub_a.status_code == 201, r_sub_a.text
            cid_a = r_sub_a.json()["complaintId"]

            r_my = auth_client.get("/api/complaints/my")
            assert r_my.status_code == 200
            assert any(c["complaintId"] == cid_a for c in r_my.json())
            print(f"PASS E2E-A: Logged-in citizen submitted {cid_a} via Nginx without OTP")

        # Scenario B: Unregistered citizen via Nginx -> initiate -> OTP -> verify-and-submit
        with httpx.Client(
            base_url=NGINX_BASE,
            headers={"Origin": FRONTEND_ORIGIN, "X-Forwarded-For": "198.51.100.88"},
            timeout=10.0,
        ) as guest_client:
            # Unauthenticated /submit rejected
            r_unauth = guest_client.post(
                "/api/complaints/submit",
                json={
                    "description": "Should fail because logged-out user must verify OTP first.",
                    "location": {"address": "Road", "city": "Nanded", "area": "Area"},
                    "durationOfProblem": "2 days",
                    "inputLanguage": "en",
                    "attachments": [],
                    "inputMethod": "text",
                },
            )
            assert r_unauth.status_code == 401

            r_init_b = guest_client.post(
                "/api/complaints/guest/initiate",
                json={
                    "citizenSnapshot": {
                        "fullName": "Guest Citizen Two",
                        "mobileNumber": MOB_UNREGISTERED,
                        "email": "guest.two@example.com",
                        "residentialAddress": "Waghala Main Road, Nanded",
                        "preferredLanguage": "hi",
                    },
                    "title": "Nginx Scenario B Guest Complaint",
                    "description": "Overflowing open drain near primary school entrance.",
                    "category": "Sanitation",
                    "subcategory": "Drainage",
                    "inputLanguage": "hi",
                    "location": {
                        "address": "Zilla Parishad School Gate",
                        "city": "Nanded",
                        "area": "Waghala",
                    },
                    "durationOfProblem": "5 days",
                    "preferredDepartmentId": "sanitation",
                    "attachments": [],
                    "inputMethod": "text",
                    "idempotencyKey": f"e2e-b-{uuid.uuid4().hex[:10]}",
                },
            )
            assert r_init_b.status_code == 200, r_init_b.text
            token_b = r_init_b.json()["submissionToken"]

            otp_b = _read_latest_otp(MOB_UNREGISTERED, "complaint_submit")
            r_ver_b = guest_client.post(
                "/api/complaints/guest/verify-and-submit",
                json={"submissionToken": token_b, "otp": otp_b},
            )
            assert r_ver_b.status_code == 201, r_ver_b.text
            cid_b = r_ver_b.json()["complaintId"]

            # Public tracking must find guest complaint immediately
            r_trk_b = guest_client.post(
                "/api/complaints/track",
                json={"complaintId": cid_b, "mobileNumber": MOB_UNREGISTERED},
            )
            assert r_trk_b.status_code == 200, r_trk_b.text
            assert r_trk_b.json()["complaintId"] == cid_b
            print(f"PASS E2E-B: Unregistered citizen verified OTP and created {cid_b} + trackable")

            # Scenario C: Existing registered user while logged out -> generic initiate -> verify reuses user_id
            r_init_c = guest_client.post(
                "/api/complaints/guest/initiate",
                json={
                    "citizenSnapshot": {
                        "fullName": "Attempted Profile Change",
                        "mobileNumber": MOB_LOGGED_IN,
                        "email": "changed@example.com",
                        "residentialAddress": "Changed Address",
                        "preferredLanguage": "en",
                    },
                    "title": "Nginx Scenario C Logged-Out Existing User",
                    "category": "Electricity",
                    "subcategory": "Streetlight Outage",
                    "description": "Streetlights along bypass road are completely non-functional.",
                    "inputLanguage": "en",
                    "location": {
                        "address": "Bypass Road Junction",
                        "city": "Nanded",
                        "area": "Kabra Nagar",
                    },
                    "durationOfProblem": "2 weeks",
                    "preferredDepartmentId": "electricity",
                    "attachments": [],
                    "inputMethod": "voice",
                    "idempotencyKey": f"e2e-c-{uuid.uuid4().hex[:10]}",
                },
            )
            assert r_init_c.status_code == 200, r_init_c.text
            assert set(r_init_c.json().keys()) == set(r_init_b.json().keys())
            token_c = r_init_c.json()["submissionToken"]
            otp_c = _read_latest_otp(MOB_LOGGED_IN, "complaint_submit")

            r_ver_c = guest_client.post(
                "/api/complaints/guest/verify-and-submit",
                json={"submissionToken": token_c, "otp": otp_c},
            )
            assert r_ver_c.status_code == 201, r_ver_c.text
            cid_c = r_ver_c.json()["complaintId"]

            # Public tracking for Scenario C complaint
            r_trk_c = guest_client.post(
                "/api/complaints/track",
                json={"complaintId": cid_c, "mobileNumber": MOB_LOGGED_IN},
            )
            assert r_trk_c.status_code == 200, r_trk_c.text

        db = SessionLocal()
        try:
            users = db.query(User).filter(User.mobile_number == MOB_LOGGED_IN).all()
            assert len(users) == 1 and str(users[0].user_id) == user_id_a
            assert users[0].full_name == "E2E Citizen One"
            assert users[0].address == "Original Home Address, Nanded"
            comp_c = db.query(Complaint).filter(Complaint.complaint_id == cid_c).first()
            assert comp_c is not None and str(comp_c.user_id) == user_id_a
            print(f"PASS E2E-C: Logged-out existing citizen reused user_id={user_id_a} for {cid_c}")
        finally:
            db.close()

    finally:
        _cleanup()


if __name__ == "__main__":
    run_e2e()
    print("ALL NGINX END-TO-END SUBMISSION TESTS PASSED")
