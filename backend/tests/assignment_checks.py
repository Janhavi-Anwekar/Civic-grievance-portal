"""Run on an empty, migrated local *_assignment_test database with development OTP enabled."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import uuid

from fastapi.testclient import TestClient

from db.session import get_engine, get_session_factory
from main import app
from models.complaint import Complaint
from models.complaint_resolution import ComplaintResolution
from models.user import User
from services.escalation import sweep
from services.staff import NewStaff, provision
from tests.case_task_checks import check, info, login
from tests.test_submission_flows import _read_latest_dev_otp


def run():
    engine = get_engine()
    if engine.url.host != "127.0.0.1" or not engine.url.database.endswith("_assignment_test"):
        raise RuntimeError("Use a disposable *_assignment_test database")
    sessions = get_session_factory()
    with sessions() as db:
        if db.query(User).first():
            raise RuntimeError("Use a fresh database")
        admin = login(provision(db, NewStaff(**info(0))))
    clients = [login(check(admin.post("/api/staff/officers", json=dict(
        **info(i), department="D002")))) for i in range(1, 5)]
    employees = sorted(r["employee"] for r in check(admin.get("/api/staff/officers")))
    check(admin.patch("/api/staff/officers/"+employees.pop(), json={"action":"rank", "level":1}))
    check(admin.post("/api/staff/officers", json=dict(**info(5), department="D002")))
    citizen = TestClient(app)
    mobile = "9700000801"
    check(citizen.post("/api/auth/register", json=dict(fullName="Demo Resident", mobileNumber=mobile,
        email="demo@example.org", address="Test Address", preferredLanguage="en", consentAccepted=True)), 201)
    citizen.headers["X-CSRF-Token"] = check(citizen.post("/api/auth/register/verify-otp", json=dict(
        mobileNumber=mobile, otp=_read_latest_dev_otp(mobile, "register"))))["csrfToken"]
    fields = dict(location={"address":"Test Street"}, durationOfProblem="Three days", inputLanguage="en",
                  description="Leaking water pipe near the school for three days.",
                  categoryId="C003", category="Water Supply", subcategory="Pipeline leakage")
    def submit(key=None):
        client = TestClient(app)
        client.cookies.update(citizen.cookies)
        client.headers["X-CSRF-Token"] = citizen.headers["X-CSRF-Token"]
        result = check(client.post("/api/complaints/submit", json=dict(
            **fields, idempotencyKey=key or uuid.uuid4().hex)), 201)
        cid = result["complaintId"]
        with sessions() as db:
            case = db.get(Complaint, cid)
            assert case.status == "assigned" and case.assigned_at
            return cid, case.assigned_officer.account.employee_id

    # Keep loads equal to test the rotation independently of balancing.
    for employee, officer in zip(employees, clients):
        cid, owner = submit()
        assert owner == employee
        check(officer.patch("/api/officer/complaints/"+cid, json=dict(
            status="resolved", resolutionDescription="Repaired joint")))
    print("PASS round robin and terminal exclusions")
    key = uuid.uuid4().hex
    first, second, third = submit(), submit(key), submit()
    assert [first[1], second[1], third[1]] == employees
    route = "/api/staff/cases/"+second[0]+"/assign"
    payload = dict(department="D002", employee=first[1])
    for reason in (None, "   ", "x"*121):
        check(admin.post(route, json=dict(**payload, reason=reason)), 422)
    payload["reason"] = "Specialist coverage"
    check(clients[0].post(route, json=payload), 403)
    check(admin.post(route, json=payload))
    assert submit(key) == (second[0], first[1])
    assert submit()[1] == second[1]
    rows = check(admin.get("/api/staff/activity"))["rows"]
    history = [r for r in rows if r.get("complaint_id") == second[0]]
    assert sum(r["action"] == "auto_assigned" for r in history) == 1
    assert any(r.get("reason") == payload["reason"] for r in history)
    print("PASS manual reason, authorization, audit, retry and least workload")
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(submit, [None]*8))
    counts = Counter(owner for _, owner in results)
    assert counts == Counter({employees[0]:2, employees[1]:3, employees[2]:3}), counts
    print("PASS concurrent balancing and role filtering")


if __name__ == "__main__":
    run()
