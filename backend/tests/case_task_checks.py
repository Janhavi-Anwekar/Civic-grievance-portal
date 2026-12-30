"""Run with python -m tests.case_task_checks on an empty migrated *_task_test database."""
import secrets
import uuid
from datetime import datetime, timezone, timedelta

import pyotp
from fastapi.testclient import TestClient

from db.session import get_engine, get_session_factory
from main import app
from models.complaint import Complaint
from models.user import User
from services.staff import provision, NewStaff


def check(r,code=200):
    assert r.status_code==code,(r.request.url.path,r.status_code)
    return r.json()


def login(inv):
    c=TestClient(app)
    secret=check(c.post("/api/staff/enroll",json={"token":inv["token"]}))["secret"]
    result=check(c.post("/api/staff/login",json=dict(token=inv["token"],password=secrets.token_urlsafe(24),code=pyotp.TOTP(secret).now())))
    c.headers["X-CSRF-Token"]=result["csrfToken"]
    return c


def info(i):return dict(fullName=f"Testing Staff {i}",email=f"staff{i}@example.org",mobileNumber=f"970000091{i}")


def run():
    engine = get_engine()
    if not engine.url.database.endswith("_task_test") or engine.url.host != "127.0.0.1":
        raise RuntimeError("Use an isolated local *_task_test database.")
    S = get_session_factory()
    gid = "CR-2026-12345678"
    with S() as db:
        if db.query(User).first():
            raise RuntimeError("Use an empty database.")
        admin = login(provision(db, NewStaff(**info(0))))
    one, two, other = [login(check(admin.post("/api/staff/officers", json=dict(
        **info(i), department=dept)))) for i, dept in enumerate(["D002", "D001", "D005"], 1)]
    with S.begin() as db:
        citizen = User(full_name="Example", mobile_number="9700000101")
        db.add(citizen)
        db.flush()
        db.add(Complaint(complaint_id=gid, user_id=citizen.user_id, description="Broken water pipe",
                         location_address="Test street", location_city="", location_area="", duration="One day",
                         official_department_id="D002", department_id="water-supply"))
    check(one.post("/api/staff/cases/"+gid+"/claim"))
    path="/api/staff/cases/"+gid
    url=path+"/tasks"
    deadline=(datetime.now(timezone.utc)+timedelta(days=1)).isoformat()
    team={o["department"]:o["employee"] for o in check(admin.get("/api/staff/officers"))}
    water,road,power=[team[x] for x in ("D002","D001","D005")]
    def create_task(title,employee,needs=None,code=201,actor=admin):
        return check(actor.post(url,json=dict(title=title,deadline=deadline,employee=employee,prerequisites=needs or [])),code).get("id")
    def tasks(actor=admin):
        return {t["id"]:t for t in check(actor.get("/api/staff/tasks"))}
    def change(actor,tid,action,employee=None,code=200,rev=None):
        return check(actor.patch(url+"/"+str(tid),json=dict(revision=rev or tasks()[tid]["revision"],action=action,employee=employee,note="Synthetic work log")),code)
    create_task("Inspect",road,actor=one,code=403)
    create_task("Inspect",road,[99999],422)
    pipe=create_task("Repair pipe",water)
    paving=create_task("Repair road",road,[pipe])
    light=create_task("Inspect streetlight",power)
    assert set(tasks(two))=={paving} and tasks(two)[paving]["waiting"]==[pipe]
    assert TestClient(app).get("/api/staff/tasks").status_code==401
    assert tasks()[paving]["status"]=="blocked"
    change(two,paving,"start",code=409)
    change(two,paving,"complete",code=409)
    change(other,paving,"complete",code=404)
    change(two,paving,"transfer",water,403)
    change(other,light,"start")
    change(one,pipe,"start")
    change(one,pipe,"complete",code=409,rev=1)
    for status in ["closed","resolved","rejected"]:
        payload=dict(status=status,resolutionDescription="All field work completed")
        assert admin.patch(path+"/status",json=payload).status_code==409
        assert one.patch("/api/officer/complaints/"+gid,json=payload).status_code==409
    print("PASS concurrent work, blocked road, stale revision, RBAC and terminal guards")
    change(one,pipe,"complete")
    assert tasks(two)[paving]["status"]=="ready"
    change(admin,paving,"transfer",water)
    assert change(admin,paving,"transfer",road)["escalated"]
    r=tasks()[paving]
    assert r["employee"]==water and [e["action"] for e in r["history"]]==["created","transfer","escalated"]
    change(admin,paving,"transfer",power,409)
    change(one,paving,"complete",code=409)
    change(admin,paving,"retain")
    change(one,paving,"start")
    change(admin,paving,"transfer",road)
    change(two,paving,"complete")
    change(other,light,"complete")
    with S() as db: assert db.get(Complaint,gid).status=="assigned"
    check(admin.patch(path+"/status",json=dict(status="resolved",resolutionDescription="Repairs confirmed by administrator")))
    create_task("New work",road,code=409)
    print("PASS unblocking, loop freeze, admin accountability, progress, manual resolution")


if __name__ == "__main__":
    run()
