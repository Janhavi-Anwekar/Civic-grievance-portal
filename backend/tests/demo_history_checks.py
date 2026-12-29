"""Run as python -m tests.demo_history_checks in a fresh, isolated demo test DB."""
from types import SimpleNamespace
from unittest.mock import patch
import uuid
import csv
import io

from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import text

from api.demo_history import Recommendations
from api.dependencies import get_current_session_and_user
from db.session import get_engine, get_session_factory
from main import app
from models.category import Category
from models.complaint import Complaint
from models.department import Department
from models.staff import Officer
from models.user import User
from repositories.complaint_repository import create_complaint_for_user
from schemas.complaint import ComplaintSubmissionRequest
from services.demo_import import SOURCE, classify, parse, validate
from services.staff import NewStaff, provision

url = get_engine().url
if (__name__ != "__main__" or url.host != "127.0.0.1" or url.port != 56147
        or url.database != "staffdemo"):
    raise RuntimeError("Use only the temporary staffdemo database")
Session = get_session_factory()
raw = SOURCE.read_bytes()
rows = parse(raw)
assert len(rows) == 800 and len(rows[0]) == 20
alternate = io.StringIO()
writer = csv.DictWriter(alternate, fieldnames=list(rows[0]), delimiter=";")
writer.writeheader()
writer.writerows(rows)
assert parse(alternate.getvalue().encode()) == rows
with Session() as db:
    masters = {c.category_id: (c, d) for c, d in db.query(Category, Department).join(
        Department, Category.responsible_department_id == Department.department_id)}
    row = next(r for r in rows if r["category_id"] == "C003" and r["status"] == "Resolved")
    for field in ("sensitive", "identity_hiding"):
        assert validate({**row, field: "TRUE"}, masters) == (None, True, [])
    for field, bad in [("grievance_id", "x"), ("status", "Done"), ("department_id", "D020"),
                       ("category_id", "C999"), ("resolution_text", ""), ("resolution_text", "N/A"),
                       ("submission_date", "invalid"), ("complaint_text", ""), ("sensitive", "unknown")]:
        assert validate({**row, field: bad}, masters)[2], field
print("PASS delimiter detection, privacy flags and invalid data")
for feedback, label in [("Satisfied","strong"), ("Partially satisfied","caution"),
                        ("No feedback received","caution"), ("","caution"), ("Not satisfied","unsuccessful")]:
    assert classify("Closed", "HUMAN_OFFICER", False, feedback, "Repaired the leaking pipe") == label
assert classify("Resolved","AI_SYSTEM_DEMO",True,"Satisfied","Repaired the pipe") == "ai_demo"
assert classify("Closed","HUMAN_OFFICER",True,"Not satisfied","Repaired the pipe") == "unsuccessful"
assert classify("Closed","HUMAN_OFFICER",False,"Satisfied","Sent to work queue") == "caution"
assert classify("In Progress","NOT_RESOLVED",False,"","") == "ongoing"
assert classify("Submitted","NOT_RESOLVED",False,"","") == "submitted"
print("PASS statuses, outcomes, AI flags and referral-only caution")

path = "/api/staff/demo-history"
client = TestClient(app)
assert client.get(path+"/stats").status_code == 401
actor = SimpleNamespace(role="admin", user_id=uuid.uuid4(), department_id=None)
app.dependency_overrides[get_current_session_and_user] = lambda: (SimpleNamespace(csrf_token="test"), actor)
assert client.post(path+"/import").status_code == 403
client.headers.update({"X-CSRF-Token": "test"})
with patch("services.demo_import.parse", return_value=rows + [row]):
    report = client.post(path+"/import").json()
assert report["total"] == 801 and report["duplicates"] == 1
assert report["imported"] == 672 and report["privacy_excluded"] == 127 and report["invalid"] == 1
assert report["missing_resolution"] == 304 and report["missing_completed_resolution"] == 0
again = client.post(path+"/import").json()
assert again["duplicates"] == 672 and again["imported"] == 0
stats = client.get(path+"/stats").json()
assert stats["total"] == 672 and len(stats["statuses"]) == 4 and len(stats["classifications"]) == 6
print("PASS import, duplicate IDs, idempotency, statistics and CSRF")
with Session() as db:
    for table in ("complaints", "complaint_resolutions", "rag_documents", "rag_outbox"):
        assert db.execute(text("SELECT count(*) FROM " + table)).scalar_one() == 0
    citizen = User(full_name="Example", mobile_number="9700000123")
    db.add(citizen)
    db.flush()
    payload = ComplaintSubmissionRequest(description="Water pipe leaking near Test Road",
        location={"address":"Private Test Road"}, durationOfProblem="3 days", inputLanguage="en",
        preferredDepartmentId="water-supply")
    case = create_complaint_for_user(db, citizen.user_id, payload, "DEMO-TEST")
    cat = db.get(Category, "C003")
    case.category_id, case.category, case.subcategory = cat.category_id, cat.category, cat.subcategory
    db.commit()
    provision(db, NewStaff(fullName="Example Admin", email="admin@example.org", mobileNumber="9700000124"))
    admin = db.query(User).filter_by(role="admin").one()
    provision(db, NewStaff(fullName="Example Officer", email="officer@example.org",
                          mobileNumber="9700000125", department="D002"), admin)
    officer = db.query(Officer).one()
    actor.role, actor.user_id, actor.department_id = "officer", officer.user_id, "water-supply"
    oid = officer.officer_id
route = path + "/cases/DEMO-TEST/recommendations"
assert client.post(path+"/import").status_code == 403
assert client.get(route).status_code == 403
with Session.begin() as db:
    db.get(Complaint,"DEMO-TEST").assigned_officer_id = oid
response = client.get(route)
assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
body = response.json()
assert body["status"] == "ready" and len(body["items"]) == 5
assert "Private Test Road" not in response.text and "complaint_text" not in response.text
for item in body["items"]:
    assert item["source"] == "SYNTHETIC_DEMO" and item["category_id"] == "C003"
    assert 0 <= item["score"] <= 1 and item["department_id"] == "D002"
    assert client.get(path+"/"+item["grievance_id"]).json() == {**item, "score": None}
    if item["status"] in ("Submitted","In Progress"):
        assert item["action"] is None
assert client.get(path+"/search?department_id=D003").json() == []
assert client.get(path+"/search?q=water&limit=1").json()
assert client.get(path+"/search?limit=101").status_code == 422
body["items"][0]["score"] = 2
try:
    Recommendations.model_validate(body)
except ValidationError:
    pass
else:
    raise AssertionError("invalid response accepted")
with Session.begin() as db:
    db.get(Category, "C003").identity_hiding = True
assert client.get(route).json()["status"] == "excluded"
assert client.get(path+"/search?category_id=C003").json() == []
print("PASS isolation, assigned officer dashboard API, detail, search, score validation and dynamic privacy")
