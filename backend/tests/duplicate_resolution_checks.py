"""Use a fresh migrated *_group_test database. No external AI or production records."""
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from db.session import get_engine, get_session_factory
from main import app
from models.category import Category
from models.complaint import Complaint
from models.complaint_resolution import ComplaintResolution
from models.staff import Activity
from models.user import User
from services.staff import provision, NewStaff
from tests.case_task_checks import check, login, info


def run():
    engine = get_engine()
    if engine.url.host != "127.0.0.1" or not engine.url.database.endswith("_group_test"):
        raise RuntimeError("Use an isolated local *_group_test database.")
    sessions = get_session_factory()
    with sessions() as db:
        if db.query(User).first():
            raise RuntimeError("Use an empty database.")
        admin = login(provision(db, NewStaff(**info(0))))
    one, other, outside = [login(check(admin.post("/api/staff/officers", json=dict(
        **info(i), department=dept)))) for i, dept in enumerate(["D002", "D002", "D001"], 1)]
    ids = [f"CR-2026-{i:08d}" for i in range(8)]
    phones = [f"970000020{i}" for i in range(8)]
    with sessions.begin() as db:
        category = db.get(Category, "C003")
        for i, cid in enumerate(ids):
            user = User(full_name="Example Citizen", mobile_number=phones[i], is_mobile_verified=True)
            db.add(user)
            db.flush()
            db.add(Complaint(complaint_id=cid, user_id=user.user_id, category_id="C003",
                             category=category.category, subcategory=category.subcategory,
                             description=f"Leaking pipe near school report {i}",
                             location_address="Other Road" if i == 4 else "School Road",
                             location_city="", location_area="", duration="One day", department_id="water-supply",
                             official_department_id="D002", transfer_requested=i == 6,
                             created_at=datetime.now(timezone.utc)-timedelta(hours=100 if i == 5 else i)))
    base = "/api/staff/cases/"
    for client, i in [(one, 0), (one, 1), (other, 7)]:
        check(client.post(base+ids[i]+"/claim"))
    path = base+ids[0]
    preview = check(one.get(path+"/duplicates"))
    versions = {r["id"]: r["updatedAt"] for r in preview["items"]}
    assert set(versions) == set(ids[1:4])
    assert outside.get(path+"/duplicates").status_code == 403
    note = "Repaired the joint and tested the water supply."
    data = dict(status="resolved", resolutionDescription=note, primaryUpdatedAt=preview["primaryUpdatedAt"],
                confirmed={cid: versions[cid] for cid in ids[1:3]})
    url = path+"/resolve-group"
    assert TestClient(app).post(url, json=data).status_code == 401
    assert outside.post(url, json=data).status_code == 403
    for cid in ids[4:]:
        bad = dict(data, confirmed={**data["confirmed"], cid: preview["primaryUpdatedAt"]})
        assert one.post(url, json=bad).status_code == 409
    assert one.post(url, json=dict(data, status="rejected")).status_code == 422
    water = next(o["employee"] for o in check(admin.get("/api/staff/officers")) if o["department"] == "D002")
    task_url = base+ids[2]+"/tasks"
    task = check(admin.post(task_url, json=dict(employee=water, title="Inspect pipe",
                 deadline=(datetime.now(timezone.utc)+timedelta(days=1)).isoformat())), 201)
    assert one.post(url, json=data).status_code == 409
    with sessions() as db:
        assert not db.query(ComplaintResolution).count()
        assert db.get(Complaint, ids[0]).status == "assigned"
        assert db.get(Complaint, ids[2]).assigned_officer_id is None
    check(admin.patch(task_url+"/"+str(task["id"]), json=dict(action="complete", note="Checked pipe", revision=1)))
    print("PASS authorization, matching, unfinished task rollback")
    assert check(one.post(url, json=data))["count"] == 3
    assert one.post(url, json=data).status_code == 409
    with sessions() as db:
        records = db.query(ComplaintResolution).all()
        assert len(records) == 3 and {r.complaint_id for r in records} == set(ids[:3])
        assert all(r.resolution_description == note and r.verification_status == "pending" for r in records)
        assert db.query(Activity).filter_by(action="group_resolution", previous=ids[0]).count() == 3
        assert db.get(Complaint, ids[3]).status == "submitted"
    citizen = TestClient(app)
    for cid, phone in zip(ids[:3], phones[:3]):
        result = check(citizen.post("/api/complaints/track", json=dict(complaintId=cid, mobileNumber=phone)))
        assert result["complaintId"] == cid and result["status"] == "resolved"
        assert note not in str(result) and not any(i in str(result) for i in ids if i != cid)
    assert citizen.post("/api/complaints/track", json=dict(
        complaintId=ids[1], mobileNumber=phones[0])).status_code == 404
    print("PASS three independent tracking IDs, same pending resolution, no cross-citizen disclosure, replay blocked")


if __name__ == "__main__":
    run()
