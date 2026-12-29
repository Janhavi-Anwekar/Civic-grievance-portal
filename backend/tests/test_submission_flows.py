from pathlib import Path
import re
import sys
import uuid
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from config.settings import get_settings
from db.session import get_session_factory
from main import app
from models.auth import AuthRateLimit, AuthSession, OtpVerification
from models.complaint import Complaint
from models.pending_submission import PendingComplaintSubmission
from models.user import User

TEST_MOBILES = ["9700000101", "9700000102", "9700000103", "9700000104"]


def _read_latest_dev_otp(mobile_number: str, purpose: str) -> str:
    log_path = Path(get_settings().dev_otp_log_path)
    lines = log_path.read_text(encoding="utf-8").splitlines()
    suffix = mobile_number[-4:]
    pattern = re.compile(rf"purpose={re.escape(purpose)}\s+mobile=\*+{suffix}\s+otp=(\d{{6}})")
    for line in reversed(lines):
        m = pattern.search(line)
        if m:
            return m.group(1)
    raise AssertionError(f"OTP not found in dev log for {mobile_number} ({purpose})")


def _cleanup_test_records() -> None:
    SessionLocal = get_session_factory()
    db = SessionLocal()
    try:
        user_ids = [
            row[0]
            for row in db.query(User.user_id)
            .filter(User.mobile_number.in_(TEST_MOBILES))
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
            PendingComplaintSubmission.mobile_number.in_(TEST_MOBILES)
        ).delete(synchronize_session=False)
        db.query(OtpVerification).filter(
            OtpVerification.mobile_number.in_(TEST_MOBILES)
        ).delete(synchronize_session=False)
        if user_ids:
            db.query(User).filter(User.user_id.in_(user_ids)).delete(
                synchronize_session=False
            )
        rate_keys = [
            f"otp_verify:complaint_submit:{m}" for m in TEST_MOBILES
        ] + [f"otp_verify:register:{m}" for m in TEST_MOBILES]
        db.query(AuthRateLimit).filter(AuthRateLimit.rate_key.in_(rate_keys)).delete(
            synchronize_session=False
        )
        db.commit()
    finally:
        db.close()


def _complaint_fields(title: str, idempotency_key: str) -> dict:
    return {
        "title": title,
        "description": "Continuous street light outage and water logging near main intersection.",
        "category": "Roads & Streetlights",
        "subcategory": "Streetlight Failure",
        "inputLanguage": "en",
        "location": {
            "address": "Opposite Civil Hospital Road",
        },
        "durationOfProblem": "4 days",
        "affectedCount": 35,
        "preferredDepartmentId": "pwd",
        "attachments": [],
        "inputMethod": "text",
        "idempotencyKey": idempotency_key,
    }


def run_submission_flow_tests() -> None:
    _cleanup_test_records()
    client = TestClient(app)

    try:
        # 1. Flow A: Logged-in citizen uses DB profile only, ignores spoofed snapshot, supports scoped idempotency
        mob_a = TEST_MOBILES[0]
        r_reg = client.post(
            "/api/auth/register",
            json={
                "fullName": "Priya Kulkarni",
                "mobileNumber": mob_a,
                "email": "priya.flowa@example.com",
                "address": "Original Saved Address, Nanded",
                "preferredLanguage": "mr",
                "consentAccepted": True,
            },
        )
        assert r_reg.status_code == 201, r_reg.text
        otp_reg = _read_latest_dev_otp(mob_a, "register")
        r_ver = client.post(
            "/api/auth/register/verify-otp",
            json={"mobileNumber": mob_a, "otp": otp_reg},
        )
        assert r_ver.status_code == 200, r_ver.text
        csrf_a = r_ver.json()["csrfToken"]
        user_a_id = r_ver.json()["user"]["userId"]

        idem_a = f"flowa-{uuid.uuid4().hex[:12]}"
        payload_a = {
            **_complaint_fields("Flow A Logged-in Complaint", idem_a),
            "categoryId": "C001", "category": "Roads and Infrastructure", "subcategory": "Potholes / damaged roads",
            "citizenSnapshot": {
                "fullName": "Spoofed Name Should Be Ignored",
                "mobileNumber": "9999999999",
                "email": "spoofed@example.com",
                "residentialAddress": "Spoofed Address",
                "preferredLanguage": "en",
            },
        }
        for invalid in ("C999", "C003", 1, "1"):
            rejected = client.post(
                "/api/complaints/submit", json={**payload_a, "categoryId": invalid},
                headers={"X-CSRF-Token": csrf_a},
            )
            assert rejected.status_code == 422
        r_sub_a = client.post(
            "/api/complaints/submit",
            json=payload_a,
            headers={"X-CSRF-Token": csrf_a},
        )
        assert r_sub_a.status_code == 201, r_sub_a.text
        cid_a = r_sub_a.json()["complaintId"]

        # Retry with same idempotencyKey returns original ID
        r_sub_a_retry = client.post(
            "/api/complaints/submit",
            json=payload_a,
            headers={"X-CSRF-Token": csrf_a},
        )
        assert r_sub_a_retry.status_code == 201, r_sub_a_retry.text
        assert r_sub_a_retry.json()["complaintId"] == cid_a

        # Verify profile in PostgreSQL was NOT overwritten
        SessionLocal = get_session_factory()
        db = SessionLocal()
        try:
            u_row = db.query(User).filter(User.user_id == uuid.UUID(user_a_id)).first()
            assert u_row is not None
            assert u_row.full_name == "Priya Kulkarni"
            assert u_row.address == "Original Saved Address, Nanded"
            c_count = db.query(Complaint).filter(Complaint.user_id == u_row.user_id).count()
            first = db.get(Complaint, cid_a)
            assert (first.category_id, first.department_id, first.official_department_id) == ("C001", "pwd", "D001")
            assert c_count == 1
        finally:
            db.close()
        print(f"PASS 1: Flow A logged-in submit + profile preservation + idempotency ({cid_a})")

        # Each request represents a distinct final review state. Reusing the same
        # idempotency key would return the already submitted complaint.
        for changes, expected in [
            ({"category": "Water Supply", "subcategory": "Pipeline leakage"}, "C003"),
            ({"category": "Water Supply", "subcategory": "Pipeline leakage", "category_id": "C003"}, "C003"),
            ({"category": "water supply", "subcategory": "Pipeline Leakage",
              "preferredDepartmentId": "pwd", "categoryId": "C003"}, "C003"),
            ({"category": None, "subcategory": None, "categoryId": "C001",
              "preferredDepartmentId": "pwd"}, None),
            ({"subcategory": "", "categoryId": "C001"}, None),
            ({"category": "Unlisted", "categoryId": None}, None),
        ]:
            review = {**payload_a, "preferredDepartmentId": None, "idempotencyKey": uuid.uuid4().hex}
            review.pop("categoryId")
            review.update(changes)
            saved = client.post("/api/complaints/submit", json=review, headers={"X-CSRF-Token": csrf_a})
            assert saved.status_code == 201, saved.text
            assert saved.json()["categoryId"] == expected
            with SessionLocal() as db:
                record = db.get(Complaint, saved.json()["complaintId"])
                assert record.category_id == expected
                if expected:
                    assert isinstance(record.category_id, str)
                    assert (record.category, record.subcategory) == ("Water Supply", "Pipeline leakage")
                    assert (record.department_id, record.official_department_id) == ("water-supply", "D002")
                    assert saved.json()["departmentId"] == "water-supply"
                else:
                    assert record.official_department_id is None
                    assert record.department_id is None
        print("PASS category correction, string IDs, cleared and incomplete classifications")

        # Logout client before Flow B & C
        client.post("/api/auth/logout", headers={"X-CSRF-Token": csrf_a})

        # 2. Flow B (Part 1): Unregistered citizen -> invalid OTP creates ZERO users & ZERO complaints
        mob_b = TEST_MOBILES[1]
        idem_b = f"flowb-{uuid.uuid4().hex[:12]}"
        r_init_b = client.post(
            "/api/complaints/guest/initiate",
            json={
                **_complaint_fields("Flow B Guest Complaint", idem_b),
                "category": None,
                "subcategory": None,
                "citizenSnapshot": {
                    "fullName": "Rohan Jadhav",
                    "mobileNumber": mob_b,
                    "email": "rohan.flowb@example.com",
                    "preferredLanguage": "hi",
                },
                "inputMethod": "voice",
            },
        )
        assert r_init_b.status_code == 200, r_init_b.text
        init_b_data = r_init_b.json()
        token_b = init_b_data["submissionToken"]
        # Generic response check: must not reveal account existence or profile info
        assert set(init_b_data.keys()) == {
            "success",
            "submissionToken",
            "expiresInSeconds",
            "resendCooldownSeconds",
            "deliveryMode",
            "message",
        }

        r_bad_otp = client.post(
            "/api/complaints/guest/verify-and-submit",
            json={"submissionToken": token_b, "otp": "000000"},
        )
        assert r_bad_otp.status_code == 401

        db = SessionLocal()
        try:
            assert db.query(User).filter(User.mobile_number == mob_b).first() is None
            assert (
                db.query(Complaint)
                .join(User, Complaint.user_id == User.user_id)
                .filter(User.mobile_number == mob_b)
                .count()
                == 0
            )
        finally:
            db.close()
        print("PASS 2: Flow B failed OTP leaves zero permanent user or complaint records")

        # 3. Flow B (Part 2): Valid OTP atomically creates verified User + Complaint; retry returns original ID
        otp_b = _read_latest_dev_otp(mob_b, "complaint_submit")
        r_ok_b = client.post(
            "/api/complaints/guest/verify-and-submit",
            json={"submissionToken": token_b, "otp": otp_b},
        )
        assert r_ok_b.status_code == 201, r_ok_b.text
        cid_b = r_ok_b.json()["complaintId"]

        with SessionLocal() as db:
            assert db.query(User).filter_by(mobile_number=mob_b).one().address == ""
            assert db.get(Complaint, cid_b).category_id is None
            assert db.get(Complaint, cid_b).official_department_id == "D001"
            assert db.get(Complaint, cid_b).location_city == ""
            assert db.get(Complaint, cid_b).location_area == ""
            assert db.get(Complaint, cid_b).location_address == "Opposite Civil Hospital Road"

        # Valid retry with same token + OTP returns same complaintId
        r_retry_b = client.post(
            "/api/complaints/guest/verify-and-submit",
            json={"submissionToken": token_b, "otp": otp_b},
        )
        assert r_retry_b.status_code == 201, r_retry_b.text
        assert r_retry_b.json()["complaintId"] == cid_b

        # Another user reusing the same idempotencyKey cannot access User B's complaint
        mob_other = TEST_MOBILES[2]
        r_init_other = client.post(
            "/api/complaints/guest/initiate",
            json={
                **_complaint_fields("Other User Same Idempotency Key", idem_b),
                "categoryId": "C001", "inputMethod": "voice", "category": "Roads and Infrastructure",
                "subcategory": "Potholes / damaged roads", "preferredDepartmentId": "electricity",
                "citizenSnapshot": {
                    "fullName": "Sneha Patil",
                    "mobileNumber": mob_other,
                    "preferredLanguage": "en",
                },
            },
        )
        assert r_init_other.status_code == 200, r_init_other.text
        token_other = r_init_other.json()["submissionToken"]
        otp_other = _read_latest_dev_otp(mob_other, "complaint_submit")
        r_ok_other = client.post(
            "/api/complaints/guest/verify-and-submit",
            json={"submissionToken": token_other, "otp": otp_other},
        )
        assert r_ok_other.status_code == 201, r_ok_other.text
        assert r_ok_other.json()["complaintId"] != cid_b
        assert r_ok_other.json()["categoryId"] == "C001"
        with SessionLocal() as db:
            guest = db.get(Complaint, r_ok_other.json()["complaintId"])
            assert (guest.category_id, guest.official_department_id, guest.department_id) == ("C001", "D001", "pwd")
        print(f"PASS 3: Flow B atomic creation ({cid_b}) + isolated idempotency verified")

        # 4. Flow C: Registered but logged-out citizen (mob_a) -> generic initiate -> verify reuses existing user_id without modifying profile
        idem_c = f"flowc-{uuid.uuid4().hex[:12]}"
        r_init_c = client.post(
            "/api/complaints/guest/initiate",
            json={
                **_complaint_fields("Flow C Logged-out Existing User Complaint", idem_c),
                "category": "Roads and Infrastructure", "subcategory": "Potholes / damaged roads",
                "citizenSnapshot": {
                    "fullName": "Different Typed Name",
                    "mobileNumber": mob_a,
                    "email": "different.typed@example.com",
                    "residentialAddress": "Different Typed Address",
                    "preferredLanguage": "en",
                },
            },
        )
        assert r_init_c.status_code == 200, r_init_c.text
        # Must be structurally identical generic payload to Flow B initiate!
        assert set(r_init_c.json().keys()) == set(init_b_data.keys())
        token_c = r_init_c.json()["submissionToken"]
        otp_c = _read_latest_dev_otp(mob_a, "complaint_submit")
        r_ok_c = client.post(
            "/api/complaints/guest/verify-and-submit",
            json={"submissionToken": token_c, "otp": otp_c},
        )
        assert r_ok_c.status_code == 201, r_ok_c.text
        cid_c = r_ok_c.json()["complaintId"]

        db = SessionLocal()
        try:
            users_a = db.query(User).filter(User.mobile_number == mob_a).all()
            assert len(users_a) == 1, "Duplicate user created for existing registered mobile!"
            assert str(users_a[0].user_id) == user_a_id
            assert users_a[0].full_name == "Priya Kulkarni"
            assert users_a[0].email == "priya.flowa@example.com"
            assert users_a[0].address == "Original Saved Address, Nanded"
            comp_c = db.query(Complaint).filter(Complaint.complaint_id == cid_c).first()
            assert comp_c is not None and str(comp_c.user_id) == user_a_id
            assert comp_c.category_id == "C001"
        finally:
            db.close()
        print(f"PASS 4: Flow C reused existing user {user_a_id} without duplicate or profile overwrite ({cid_c})")

        # 5. Atomic DB rollback test: if DB fails after OTP check, OTP MUST NOT be permanently consumed
        mob_d = TEST_MOBILES[3]
        idem_d = f"flowd-{uuid.uuid4().hex[:12]}"
        r_init_d = client.post(
            "/api/complaints/guest/initiate",
            json={
                **_complaint_fields("Flow D DB Rollback Test", idem_d),
                "citizenSnapshot": {
                    "fullName": "Rollback Test Citizen",
                    "mobileNumber": mob_d,
                    "preferredLanguage": "en",
                },
            },
        )
        assert r_init_d.status_code == 200, r_init_d.text
        token_d = r_init_d.json()["submissionToken"]
        otp_d = _read_latest_dev_otp(mob_d, "complaint_submit")

        with patch(
            "repositories.complaint_repository.create_complaint_for_user",
            side_effect=OperationalError("INSERT", {}, Exception("Simulated DB outage")),
        ):
            r_fail_d = client.post(
                "/api/complaints/guest/verify-and-submit",
                json={"submissionToken": token_d, "otp": otp_d},
            )
        assert r_fail_d.status_code == 503

        db = SessionLocal()
        try:
            otp_row = (
                db.query(OtpVerification)
                .filter(
                    OtpVerification.mobile_number == mob_d,
                    OtpVerification.purpose == "complaint_submit",
                )
                .order_by(OtpVerification.created_at.desc())
                .first()
            )
            assert otp_row is not None and otp_row.consumed_at is None, (
                "OTP was permanently consumed despite DB rollback!"
            )
            assert db.query(User).filter(User.mobile_number == mob_d).first() is None
        finally:
            db.close()

        # Retry without failure succeeds using the same unconsumed OTP!
        r_recover_d = client.post(
            "/api/complaints/guest/verify-and-submit",
            json={"submissionToken": token_d, "otp": otp_d},
        )
        assert r_recover_d.status_code == 201, r_recover_d.text
        print(f"PASS 5: DB rollback preserved OTP and recovered on retry ({r_recover_d.json()['complaintId']})")

    finally:
        _cleanup_test_records()


if __name__ == "__main__":
    run_submission_flow_tests()
    print("ALL PHASE 1 SUBMISSION FLOW TESTS PASSED")
