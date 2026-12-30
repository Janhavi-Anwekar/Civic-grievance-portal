"""Run as python -m tests.staff_workflow_checks on a disposable migrated staff database."""
import secrets
import pyotp
from fastapi.testclient import TestClient
from main import app
from db.session import get_session_factory, get_engine
from services.staff import provision, NewStaff
from models.staff import Staff
from models.user import User
from models.complaint import Complaint

url = get_engine().url
if __name__ != "__main__" or url.host != "127.0.0.1" or url.port != 56147 or not url.database.startswith("staff"):
    raise RuntimeError("Use a fresh isolated staff test database only.")
Session = get_session_factory()
password = secrets.token_urlsafe(24)


def login(invite):
    c = TestClient(app)
    t = {"token": invite["token"]}
    secret = c.post("/api/staff/enroll", json=t).json()["secret"]
    body = dict(password=password, code=pyotp.TOTP(secret).now())
    r = c.post("/api/staff/login", json={**body, **t})
    assert r.status_code == 200, r.status_code
    c.headers.update({"X-CSRF-Token": r.json()["csrfToken"]})
    assert c.post("/api/staff/enroll", json=t).status_code == 401
    assert c.post("/api/staff/login", json={**body, "employee": invite["employee"]}).status_code == 401
    return c


def details(i):
    return dict(fullName=f"Testing Staff {i}", email=f"staff{i}@example.org", mobileNumber=f"970000091{i}")


with Session() as db:
    admin = login(provision(db, NewStaff(**details(0))))
clients = []
for i in range(1,4):
    data = dict(**details(i), department="D002" if i < 3 else "D003")
    r = admin.post("/api/staff/officers", json=data)
    assert r.status_code == 200, r.status_code
    clients.append(login(r.json()))
one,two,other = clients
assert one.get("/api/admin/users").status_code == 403
assert one.post("/api/auth/login/request-otp", json={"mobileNumber": details(1)["mobileNumber"]}).status_code == 403
assert len(admin.get("/api/staff/officers").json()) == 3
print("PASS bootstrap, enrollment, TOTP, token & code replay prevention, role checks, OTP bypass prevention")

from repositories.complaint_repository import create_complaint_for_user
from schemas.complaint import ComplaintSubmissionRequest
from concurrent.futures import ThreadPoolExecutor

with Session() as db:
    citizen = User(full_name="Case tester",mobile_number="9700000920")
    db.add(citizen)
    db.flush()
    for i,dept in enumerate([None, "water-supply", "grievance-coordination"]):
        p = ComplaintSubmissionRequest(description="Water pipe burst near the station", location={"address":"Station Road"},
            durationOfProblem="3 days", inputLanguage="mr", preferredDepartmentId=dept)
        case=create_complaint_for_user(db,citizen.user_id,p,"TEST-CASE-"+str(i))
        assert case.official_department_id == [None,"D002","D020"][i]
        assert case.category is None and case.subcategory is None
    db.commit()
print("PASS unassigned and explicit department records")
path="/api/staff/cases/TEST-CASE-1"
status="/api/officer/complaints/TEST-CASE-1"
assert other.post(path+"/claim").status_code==403
assert not other.get("/api/officer/complaints").json()
assert len(one.get("/api/officer/complaints").json())==1
with ThreadPoolExecutor(2) as pool:
    results=list(pool.map(lambda c:c.post(path+"/claim").status_code,[one,two]))
assert sorted(results)==[200,409], results
owner=clients[results.index(200)]
loser=clients[results.index(409)]
assert loser.patch(status,json={"status":"resolved","officerNotes":"Done"}).status_code==409
assert owner.patch(status,json={"status":"in_progress"}).status_code==200
assert owner.post(path+"/evidence",files={"file":("sample.png",bytes.fromhex("89504e470d0a1a0a"))}).status_code==200
assert owner.patch(status,json={"status":"under_review","forwardToCoordination":True}).status_code==200
assert admin.post(path+"/assign",json={"department":"D003","reason":"Correct department"}).status_code==200
assert owner.patch(status,json={"status":"resolved"}).status_code==403
assert other.post(path+"/claim").status_code==200
with Session() as db:
    case = db.get(Complaint, "TEST-CASE-1")
    case.category_id = "C006"
    case.officer_notes = "Keep this note"
    db.commit()
assert other.patch(status,json={"status":"resolved","officerNotes":"Verified"}).status_code==200
assert admin.get("/api/staff/activity").json()["rows"][0]["action"]=="status"
assert len({r["employee_id"] for r in other.get("/api/staff/activity").json()["rows"]})==1
from models.category import Category
from services.resolutions import approved_text

cid = "TEST-CASE-1"
history = "/api/staff/resolutions"


def rows():
    return admin.get(history).json()["rows"]


def endpoint(row, operation="review"):
    return path + "/resolutions/" + row["id"] + "/" + operation


first, = rows()
assert first["status"] == "pending" and first["version"] == 1
assert not owner.get(history).json()["rows"]
assert other.get(history).json()["rows"][0]["description"] == "Verified"
approve = {"decision": "verified"}
assert other.post(endpoint(first), json=approve).status_code == 403
assert TestClient(app).post(endpoint(first), json=approve).status_code in (401, 403)
assert admin.post(endpoint(first), json={"decision": "rejected"}).status_code == 422
assert admin.post(endpoint(first), json={"decision": "rejected", "reason": "Incomplete"}).status_code == 200
assert other.get(history).json()["rows"][0]["reason"] == "Incomplete"
assert other.patch(status, json={"status": "resolved", "resolutionDescription": " "}).status_code == 422
correction = {"status": "resolved", "resolutionDescription": "Collected waste for Test Person at 12 Test St, 9700000000"}
assert other.patch(status, json=correction).status_code == 200
second, old = rows()
assert second["version"] == 2 and old["status"] == "rejected"
assert admin.post(endpoint(first), json=approve).status_code == 409
assert admin.post(endpoint(second, "privacy"), json=dict(confirmed=True, problem="", action="", summary="")).status_code == 409
assert admin.post(endpoint(second), json=approve).status_code == 200
assert admin.post(endpoint(second), json=approve).status_code == 409
print("PASS pending, restricted history, independent review, rejection, correction, stale and repeated reviews")
second = rows()[0]
assert second["status"] == "verified" and second["problem"] == "Missed waste collection"
privacy = dict(confirmed=True, problem=second["problem"], action="collect",
               summary="Collected the waste and cleaned the site.")
url_privacy = endpoint(second, "privacy")
for invalid in [dict(confirmed=False), dict(summary="test@example.org"), dict(action="raw"),
                dict(problem="12 Test St"), dict(notes="private")]:
    assert admin.post(url_privacy, json={**privacy, **invalid}).status_code == 422
with Session() as db:
    case = db.get(Complaint, cid)
    assert case.officer_notes == "Keep this note" and approved_text(db, case) is None
    assert approved_text(db, db.get(Complaint, "TEST-CASE-0")) is None
assert other.post(url_privacy, json=privacy).status_code == 403
for flag in ("sensitive", "identity_hiding"):
    with Session() as db:
        setattr(db.get(Category, "C006"), flag, True)
        db.commit()
    assert admin.post(url_privacy, json=privacy).status_code == 409
    with Session() as db:
        setattr(db.get(Category, "C006"), flag, False)
        db.commit()
assert admin.post(url_privacy, json=privacy).status_code == 200
assert admin.post(url_privacy, json=privacy).status_code == 409
with Session() as db:
    case = db.get(Complaint, cid)
    assert approved_text(db, case) == {"problem": privacy["problem"], "resolution": privacy["summary"]}
    category = db.get(Category, "C006")
    for obj, key, value in [(category, "sensitive", True), (category, "identity_hiding", True),
                            (case, "transfer_requested", True), (case, "official_department_id", None),
                            (case, "category_id", None), (case, "resolved_at", None)]:
        previous_value = getattr(obj, key)
        setattr(obj, key, value)
        assert approved_text(db, case) is None
        setattr(obj, key, previous_value)
print("PASS privacy attestation, allowlisted output only, legacy case, notes, category, department and transfer gates")
assert other.patch(status, json={**correction, "status":"closed"}).status_code == 200
assert rows()[0]["id"] == second["id"]
with Session() as db:
    assert approved_text(db, db.get(Complaint, cid)) is not None
assert other.patch(status, json={"status":"resolved","resolutionDescription":"Updated work"}).status_code == 200
third, previous, rejected = rows()
assert previous["status"] == "invalidated" and third["status"] == "pending"
assert admin.post(endpoint(third), json=approve).status_code == 200
assert other.patch(status, json={"status":"in_progress"}).status_code == 200
assert rows()[0]["status"] == "invalidated"
with Session() as db:
    assert approved_text(db, db.get(Complaint, cid)) is None
assert admin.patch(path + "/status", json=correction).status_code == 200
fourth = rows()[0]
assert fourth["version"] == 4 and not fourth["canReview"]
assert admin.post(endpoint(fourth), json=approve).status_code == 403
print("PASS edit and reopen invalidation, retained versions, administrator self-review blocked")

emp=other.get("/api/staff/activity").json()["employee"]
assert admin.patch("/api/staff/officers/"+emp,json={"action":"suspend"}).status_code==200
assert other.get("/api/staff/activity").status_code==401
print("PASS department isolation, concurrent claims, ownership, evidence, transfers, resolution, audit and suspension")

assert len(admin.get("/api/staff/directory").json())==20
assert admin.patch("/api/staff/directory/D009",json={"scope":"Sample","jurisdiction":"Sample"}).status_code==200
assert one.patch("/api/staff/directory/D009",json={"scope":"Sample","jurisdiction":"Sample"}).status_code==403
assert admin.post("/api/staff/cases/TEST-CASE-0/assign",json={"department":"D009","reason":"Initial manual routing"}).status_code==200
assert admin.get("/api/admin/complaints").status_code==200
assert admin.post("/api/staff/officers",json=dict(**details(1),department="D002")).status_code==409
assert admin.patch("/api/staff/officers/"+emp,json={"action":"restore"}).status_code==200
r=admin.patch("/api/staff/officers/"+emp,json={"action":"reset"})
assert r.status_code==200
replacement=login(r.json())
assert replacement.post("/api/auth/logout").status_code==200
assert replacement.get("/api/staff/activity").status_code==401
assert one.post("/api/auth/register",json=dict(**details(1),consentAccepted=True)).status_code==409
print("PASS directory permissions, D009 routing, duplicates, reset, logout, registration isolation")
