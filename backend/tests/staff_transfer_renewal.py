"""Run via python -m scripts.staff_demo --verify against a new disposable cluster only."""
from datetime import datetime, timedelta, timezone
import secrets
import pyotp
from fastapi.testclient import TestClient


def verify(app, factory):
    from models.staff import Staff, Officer, Activity
    from models.user import User
    from models.complaint import Complaint
    from repositories.complaint_repository import create_complaint_for_user
    from schemas.complaint import ComplaintSubmissionRequest
    from services.staff import NewStaff, provision

    with factory() as db:
        url = db.get_bind().url
        if (not __debug__ or url.host != "127.0.0.1" or not url.database.startswith("staff_demo_")
                or db.query(User).count()):
            raise RuntimeError("Requires empty isolated demo database")
    password = secrets.token_urlsafe(24)

    def activate(invite):
        client = TestClient(app)
        token = {"token": invite["token"]}
        secret = client.post("/api/staff/enroll", json=token).json()["secret"]
        result = client.post("/api/staff/login", json=dict(**token, password=password,
                             code=pyotp.TOTP(secret).now()))
        assert result.status_code == 200
        client.headers["X-CSRF-Token"] = result.json()["csrfToken"]
        return client, secret

    with factory() as db:
        admin, _ = activate(provision(db, NewStaff(fullName="Demo Admin",
            mobileNumber="9700000910", email="admin@example.org")))
        citizen = User(full_name="Demo Citizen", mobile_number="9700000920")
        db.add(citizen)
        db.flush()
        for cid, dept in [("DEMO-WATER", "water-supply"), ("DEMO-PWD", "pwd")]:
            create_complaint_for_user(db, citizen.user_id, ComplaintSubmissionRequest(
                description="Synthetic case for department test", location={"address":"Test Road"},
                durationOfProblem="3 days", inputLanguage="en", preferredDepartmentId=dept), cid)
        db.commit()

    def create(i, department):
        response = admin.post("/api/staff/officers", json=dict(fullName=f"Demo Officer {i}",
            mobileNumber=f"970000091{i}", email=f"officer{i}@example.org", department=department,
            designation="Senior Engineer", jurisdiction="Nanded"))
        assert response.status_code == 200
        return response.json()

    first = create(1, "D002")
    officer, secret = activate(first)
    path = "/api/staff/officers/" + first["employee"]
    water = "/api/complaints/DEMO-WATER"
    works = "/api/complaints/DEMO-PWD"
    assert officer.get(water).status_code == 200 and officer.get(works).status_code == 403
    assert officer.post("/api/staff/cases/DEMO-WATER/claim").status_code == 200
    move = dict(action="move", department="D001")
    assert officer.patch(path, json=move).status_code == 403
    assert admin.patch(path, json=move).status_code == 200
    assert officer.get(water).status_code == 401
    with factory() as db:
        case = db.query(Complaint).filter_by(complaint_id="DEMO-WATER").one()
        assert case.assigned_officer_id is None and case.status == "under_review"
        assert db.query(Activity).filter_by(action="move", previous=first["employee"]).count() == 1
    # Wait for a genuine new TOTP window without bypassing replay checks.
    import time
    time.sleep(31 - time.time() % 30)
    assert officer.post("/api/staff/login", json=dict(employee=first["employee"],
        password=password, code=pyotp.TOTP(secret).now())).status_code == 200
    assert officer.get(water).status_code == 403 and officer.get(works).status_code == 200
    print("PASS transfer, release, audit, revocation and access after new login", flush=True)

    # Reproduce the pending Public Works account using synthetic contact data only.
    pending = create(2, "D001")
    employee = pending["employee"]
    assert employee == "OFF-000003"
    with factory.begin() as db:
        account = db.query(Staff).filter_by(employee_id=employee).one()
        uid = account.user_id
        account.activation_until = datetime.now(timezone.utc) - timedelta(minutes=1)
    def expired():
        return TestClient(app).post("/api/staff/enroll", json={"token":pending["token"]})
    assert expired().status_code == 401
    reset = admin.patch("/api/staff/officers/" + employee, json={"action":"reset"})
    assert reset.status_code == 200 and reset.json()["employee"] == employee
    assert expired().status_code == 401
    renewed, _ = activate(reset.json())
    assert renewed.get(works).status_code == 200
    with factory() as db:
        assert db.query(Officer).count() == 2
        account = db.get(Staff, uid)
        assert account.employee_id == employee and account.activation_hash is None
        assert db.query(Activity).filter_by(action="reset", previous=employee).count() == 1
    print("PASS expired invitation, renewal, old token rejected, activation and ID preserved")
