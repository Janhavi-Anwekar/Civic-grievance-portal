"""Run on an empty, migrated local *_sla_test database with development OTP enabled."""
from datetime import timedelta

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
    if engine.url.host != "127.0.0.1" or not engine.url.database.endswith("_sla_test"):
        raise RuntimeError("Use a disposable *_sla_test database")
    sessions = get_session_factory()
    with sessions() as db:
        if db.query(User).first():
            raise RuntimeError("Use a fresh database")
        admin = login(provision(db, NewStaff(**info(0))))
    duty, supervisor, senior = [login(check(admin.post("/api/staff/officers", json=dict(
        **info(i), department="D002")))) for i in range(1, 4)]
    team = check(admin.get("/api/staff/officers"))
    for level in (1, 2):
        check(admin.patch("/api/staff/officers/"+team[level]["employee"], json={"action":"rank", "level":level}))
    citizen = TestClient(app)
    mobile = "9700000801"
    check(citizen.post("/api/auth/register", json=dict(fullName="Demo Resident", mobileNumber=mobile,
        email="demo@example.org", address="Test Address", preferredLanguage="en", consentAccepted=True)), 201)
    citizen.headers["X-CSRF-Token"] = check(citizen.post("/api/auth/register/verify-otp", json=dict(
        mobileNumber=mobile, otp=_read_latest_dev_otp(mobile, "register"))))["csrfToken"]
    fields = dict(location={"address":"Test Street"}, durationOfProblem="Three days", inputLanguage="en",
                  description="Leaking water pipe near the school for three days.",
                  categoryId="C003", category="Water Supply", subcategory="Pipeline leakage")
    cid = check(citizen.post("/api/complaints/submit", json=fields), 201)["complaintId"]
    def verify_scope(expected):
        for client in (duty, supervisor, senior):
            visible = check(client.get("/api/officer/complaints"))
            assert (cid in [r["complaintId"] for r in visible]) == (client is expected)
            assert client.get("/api/complaints/"+cid).status_code == (200 if client is expected else 403)
        assert admin.get("/api/complaints/"+cid).status_code == 200
        assert citizen.get("/api/complaints/"+cid).status_code == 200

    verify_scope(duty)
    assert supervisor.post("/api/staff/cases/"+cid+"/claim").status_code == 403
    assert check(duty.get("/api/staff/escalations"))[0]["owner"] == team[0]["employee"]
    check(duty.patch("/api/officer/complaints/"+cid, json=dict(
        status="resolved", resolutionDescription="Repaired joint")))
    path = "/api/complaints/"+cid
    detail = check(citizen.get(path))
    dispute = dict(reason="Water is still leaking.", version=detail["updatedAt"])
    assert TestClient(app).post(path+"/dispute", json=dispute).status_code == 401
    assert check(citizen.post(path+"/dispute", json=dispute))["level"] == 1
    assert citizen.post(path+"/dispute", json=dispute).status_code == 409
    board = "/api/staff/escalations"
    verify_scope(supervisor)
    assert check(duty.get(board)) == []
    assert check(supervisor.get(board))[0]["owner"] == team[1]["employee"]
    with sessions() as db:
        assert db.query(ComplaintResolution).one().verification_status == "invalidated"
        original = db.get(Complaint, cid).created_at
        due = db.get(Complaint, cid).service_due_at
    assert sweep(due-timedelta(seconds=1)) == 0
    assert sweep(due) == 1 and sweep(due) == 0
    verify_scope(senior)
    assert check(senior.get(board))[0]["owner"] == team[2]["employee"]
    with sessions() as db:
        due = db.get(Complaint, cid).service_due_at
    assert sweep(due) == 1 and sweep(due) == 0
    with sessions() as db:
        assert original == db.get(Complaint, cid).created_at
    verify_scope(None)
    row = check(admin.get(board))[0]
    assert row["intervention"] and [e["cause"] for e in row["events"]] == [
        "assignment","resolved","dispute","deadline","deadline"]
    assert check(admin.get(board+"/demo/3"))["intervention"]
    assert check(admin.get(board))[0] == row and duty.get(board+"/demo/0").status_code == 403
    print("PASS owner dispute, invalidation, deadlines, replay safety, escalation timeline and demo isolation")


if __name__ == "__main__":
    run()
