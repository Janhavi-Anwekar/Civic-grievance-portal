from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import httpx
from config.settings import get_settings
from db.session import get_session_factory
from models.auth import AuthRateLimit, AuthSession, OtpVerification
from models.complaint import Complaint
from models.user import User

NGINX_BASE = "http://localhost"
FRONTEND_ORIGIN = "http://localhost:5173"
E2E_MOBILE = "9799887766"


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


def _cleanup() -> None:
    SessionLocal = get_session_factory()
    db = SessionLocal()
    try:
        user_ids = [
            row[0]
            for row in db.query(User.user_id)
            .filter(User.mobile_number == E2E_MOBILE)
            .all()
        ]
        if user_ids:
            db.query(Complaint).filter(Complaint.user_id.in_(user_ids)).delete(
                synchronize_session=False
            )
            db.query(AuthSession).filter(AuthSession.user_id.in_(user_ids)).delete(
                synchronize_session=False
            )
            db.query(OtpVerification).filter(
                OtpVerification.mobile_number == E2E_MOBILE
            ).delete(synchronize_session=False)
            db.query(User).filter(User.user_id.in_(user_ids)).delete(
                synchronize_session=False
            )
        db.query(AuthRateLimit).filter(
            AuthRateLimit.rate_key.like(f"%{E2E_MOBILE}%")
        ).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


def run_live_nginx_auth_e2e() -> None:
    _cleanup()
    headers = {"Origin": FRONTEND_ORIGIN}

    try:
        with httpx.Client(base_url=NGINX_BASE, headers=headers, timeout=15.0) as client:
            # 1. Register via Nginx
            r_reg = client.post(
                "/api/auth/register",
                json={
                    "fullName": "Nginx E2E Citizen",
                    "mobileNumber": E2E_MOBILE,
                    "email": "e2e@example.com",
                    "address": "Ward 4, Nanded",
                    "preferredLanguage": "en",
                    "consentAccepted": True,
                },
            )
            assert r_reg.status_code == 201, r_reg.text
            assert "otp" not in r_reg.json()
            otp = _read_last_dev_otp(E2E_MOBILE)

            # 2. Verify OTP via Nginx -> receives HttpOnly cookie + CSRF token
            r_ver = client.post(
                "/api/auth/register/verify-otp",
                json={"mobileNumber": E2E_MOBILE, "otp": otp},
            )
            assert r_ver.status_code == 200, r_ver.text
            csrf = r_ver.json()["csrfToken"]
            assert "jansetu_session" in client.cookies

            # 3. Check /api/auth/me works with cookie through Nginx
            r_me = client.get("/api/auth/me")
            assert r_me.status_code == 200
            assert r_me.json()["user"]["role"] == "citizen"

            # 4. Citizen blocked from /api/officer/complaints and /api/admin/users
            assert client.get("/api/officer/complaints").status_code == 403
            assert client.get("/api/admin/users").status_code == 403

            # 5. Authenticated complaint submission with CSRF token
            r_sub = client.post(
                "/api/complaints/submit",
                headers={"X-CSRF-Token": csrf},
                json={
                    "citizenSnapshot": {
                        "fullName": "Nginx E2E Citizen",
                        "mobileNumber": E2E_MOBILE,
                        "residentialAddress": "Ward 4, Nanded",
                        "preferredLanguage": "en",
                    },
                    "title": "Water leak via Nginx auth cookie",
                    "description": "Authenticated citizen complaint through Nginx proxy.",
                    "inputLanguage": "en",
                    "location": {
                        "address": "Road 4",
                        "city": "Nanded",
                        "area": "Ward 4",
                    },
                    "durationOfProblem": "2 days",
                    "preferredDepartmentId": "water-supply",
                    "attachments": [],
                    "inputMethod": "text",
                },
            )
            assert r_sub.status_code == 201, r_sub.text
            cid = r_sub.json()["complaintId"]

            # 6. Citizen sees own complaint in /api/complaints/my
            my_list = client.get("/api/complaints/my").json()
            assert len(my_list) == 1 and my_list[0]["complaintId"] == cid

            # 7. Logout via Nginx revokes cookie session
            r_out = client.post("/api/auth/logout", headers={"X-CSRF-Token": csrf})
            assert r_out.status_code == 200
            assert client.get("/api/auth/me").status_code == 401
            print(f"PASS LIVE NGINX AUTH & RBAC E2E: {cid}")
    finally:
        _cleanup()


if __name__ == "__main__":
    run_live_nginx_auth_e2e()
