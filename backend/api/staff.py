from uuid import UUID
from pydantic import StrictBool
from services import resolutions, rag_retrieval, case_tasks, hotspots, hotspot_client
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy.orm import Session

from fastapi import UploadFile
from services.cases import locked_case, update_status
from services import duplicate_resolution, escalation, incidents
from schemas.complaint import OfficerComplaintUpdateRequest
from models.department import Department
from api.auth import _set_session_cookie
from api.dependencies import require_roles, require_roles_with_csrf, get_current_session_and_user
from config.settings import get_settings
from db.session import get_db
from models.auth import AuthSession
from models.complaint import Complaint
from models.staff import Activity, Evidence, Officer, Staff
from models.user import User
from services import staff
from services.assignment import SYSTEM_ACTIONS, destination
from services.staff import DEPARTMENTS

router = APIRouter(prefix="/staff", tags=["Staff"])
reader = require_roles("admin", "officer")
manager = require_roles_with_csrf("admin")
writer = require_roles_with_csrf("admin", "officer")


class Invitation(BaseModel):
    token: SecretStr


class Login(BaseModel):
    employee: str = Field(default="", max_length=32)
    password: SecretStr
    code: SecretStr
    token: SecretStr | None = None


@router.post("/enroll")
def enroll(data: Invitation, response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    return staff.start_enrollment(db, data.token.get_secret_value())


@router.post("/login")
def login(data: Login, response: Response, db: Session = Depends(get_db)):
    response.headers["Cache-Control"] = "no-store"
    password = data.password.get_secret_value()
    code = data.code.get_secret_value()
    if not 12 <= len(password) <= 128 or len(code) != 6 or not code.isascii() or not code.isdigit():
        raise HTTPException(401, "Invalid staff credentials.")
    raw, _, result = staff.authenticate(db, data.employee.strip().upper(), password,
                                        code, data.token.get_secret_value() if data.token else None)
    _set_session_cookie(response, raw, get_settings())
    return result


@router.post("/officers")
def create(data: staff.NewStaff, response: Response, db: Session = Depends(get_db), admin=Depends(manager)):
    response.headers["Cache-Control"] = "no-store"
    return staff.provision(db, data, admin)


@router.get("/officers")
def officers(db: Session = Depends(get_db), admin=Depends(require_roles("admin"))):
    rows = db.query(Officer, Staff, User).join(Staff, Officer.user_id == Staff.user_id).join(
        User, User.user_id == Staff.user_id).order_by(Staff.employee_id)
    return [dict(employee=a.employee_id, name=u.full_name, department=o.department_id,
                 active=u.is_active, pending=bool(a.activation_hash), level=o.escalation_level, designation=o.designation,
                 jurisdiction=o.jurisdiction) for o, a, u in rows]


@router.get("/escalations")
def escalation_board(response: Response, db: Session = Depends(get_db), actor=Depends(reader)):
    response.headers["Cache-Control"] = "private, no-store"
    return escalation.dashboard(db, actor)


@router.get("/escalations/demo/{step}")
def simulated_deadline(step: int, actor=Depends(require_roles("admin"))):
    if not 0 <= step <= 3:
        raise HTTPException(422, "Invalid step")
    return escalation.demo(step)


class Manage(BaseModel):
    action: Literal["suspend", "restore", "reset", "move", "rank"]
    level: int | None = Field(None, ge=0, le=2, strict=True)
    department: str | None = None


@router.patch("/officers/{employee}")
def manage(employee: str, data: Manage, response: Response, db: Session = Depends(get_db), admin=Depends(manager)):
    response.headers["Cache-Control"] = "no-store"
    account = db.query(Staff).filter_by(employee_id=employee).with_for_update().first()
    officer = db.query(Officer).filter_by(user_id=account.user_id).with_for_update().first() if account else None
    if not officer:
        raise HTTPException(404, "Officer not found.")
    user = db.get(User, account.user_id)
    result = {"employee": employee}
    if data.action == "move" and data.department == officer.department_id:
        raise HTTPException(409, "Officer already assigned to this department.")
    if data.action == "rank":
        if data.level is None:
            raise HTTPException(422, "Rank required.")
        if db.query(Complaint).filter(Complaint.assigned_officer_id == officer.officer_id,
                Complaint.status.notin_(escalation.TERMINAL)).first():
            raise HTTPException(409, "Reassign active complaints before changing rank.")
        officer.escalation_level = data.level
    elif data.action == "move":
        if data.department not in DEPARTMENTS:
            raise HTTPException(422, "Invalid department.")
        user.department_id = DEPARTMENTS[data.department][1]
        officer.department_id = data.department
    elif data.action == "reset":
        if not user.is_active:
            raise HTTPException(409, "Restore account first.")
        result = staff.invite(db, account)
    else:
        user.is_active = data.action == "restore"
    now = datetime.now(timezone.utc)
    if data.action in ("move", "suspend"):
        for case in db.query(Complaint).filter_by(assigned_officer_id=officer.officer_id).filter(
                Complaint.status.notin_(["closed", "resolved", "rejected"])).with_for_update():
            escalation.release(db, case, now)
            case.assigned_officer_id = case.assigned_at = None
            case.status = "under_review"
            staff.log(db, admin, "released", case.complaint_id,
                      destination(case.official_department_id, employee), destination(case.official_department_id))
        db.query(AuthSession).filter_by(user_id=user.user_id, revoked_at=None).update({"revoked_at": now})
    officer.updated_at = now
    staff.log(db, admin, data.action, previous=employee, current=str(data.level) if data.action == "rank" else officer.department_id)
    db.commit()
    return result


@router.get("/security-incidents")
def security_incidents(response: Response, before: int | None = None,
                       db: Session = Depends(get_db), admin=Depends(require_roles("admin"))):
    response.headers["Cache-Control"] = "no-store"
    rows = db.query(Activity).filter(Activity.employee_id == "SYSTEM", Activity.action.in_(
        ("security_filtered", "security_clarify", "security_review", "security_excluded")))
    if before:
        rows = rows.filter(Activity.id < before)
    return [dict(id=r.id, createdAt=r.created_at, source=r.previous, outcome=r.action[9:],
                 reasons=r.current.split(","), complaintId=r.complaint_id)
            for r in rows.order_by(Activity.id.desc()).limit(50)]


@router.get("/activity")
def history(before: int | None = None, db: Session = Depends(get_db), actor=Depends(reader)):
    employee = db.get(Staff, actor.user_id).employee_id
    query = db.query(Activity).filter((Activity.employee_id != "SYSTEM") | Activity.action.in_(SYSTEM_ACTIONS))
    if actor.role == "officer":
        query = query.filter_by(employee_id=employee)
    if before:
        query = query.filter(Activity.id < before)
    level = db.query(Officer.escalation_level).filter_by(user_id=actor.user_id).scalar() if actor.role == "officer" else None
    rows = []
    for entry in query.order_by(Activity.id.desc()).limit(100):
        fields = {column.name: getattr(entry, column.name) for column in Activity.__table__.columns}
        if entry.action == "assigned" and entry.current:
            # New overrides store one short reason after the destination in the audit value.
            fields["current"], _, reason = entry.current.partition("\n")
            if reason:
                fields["reason"] = reason
        rows.append(fields)
    return {"employee": employee, "level": level, "rows": rows}



@router.get("/hotspots/demo")
def hotspot_demo(actor=Depends(reader)):
    return hotspots.comparison()


@router.get("/cases/{cid}/hotspot")
def hotspot(cid: str, response: Response, db: Session = Depends(get_db), actor=Depends(reader)):
    response.headers["Cache-Control"] = "private, no-store"
    return hotspots.current(db, actor, cid)[0]


@router.post("/cases/{cid}/hotspot/analyze")
def hotspot_explanation(cid: str, response: Response, language: hotspots.Language = "en",
                        db: Session = Depends(get_db), actor=Depends(writer),
                        session=Depends(get_current_session_and_user)):
    response.headers["Cache-Control"] = "private, no-store"
    return hotspot_client.explain(db, actor, session[0].session_id, cid, language)


@router.post("/cases/{cid}/hotspot/review")
def hotspot_review(cid: str, data: hotspots.Decision, response: Response,
                   db: Session = Depends(get_db), actor=Depends(writer)):
    response.headers["Cache-Control"] = "private, no-store"
    return hotspots.review(db, actor, cid, data)


@router.get("/tasks")
def tasks(response: Response, db: Session = Depends(get_db), actor=Depends(reader)):
    response.headers["Cache-Control"] = "no-store"
    return case_tasks.visible(db, actor)


@router.post("/cases/{cid}/tasks", status_code=201)
def add_task(cid: str, data: case_tasks.NewTask, db: Session = Depends(get_db), actor=Depends(manager)):
    return case_tasks.create(db, actor, cid, data)


@router.patch("/cases/{cid}/tasks/{tid}")
def change_task(cid: str, tid: int, data: case_tasks.Change, db: Session = Depends(get_db), actor=Depends(writer)):
    return case_tasks.change(db, actor, cid, tid, data)


@router.get("/cases/{cid}/incident")
def incident(cid: str, response: Response, db: Session = Depends(get_db), actor=Depends(reader)):
    response.headers["Cache-Control"] = "private, no-store"
    return incidents.details(db, actor, cid)


@router.post("/cases/{cid}/incident")
def incident_review(cid: str, data: incidents.Review, db: Session = Depends(get_db), actor=Depends(writer)):
    return incidents.decide(db, actor, cid, data)


@router.get("/cases/{cid}/duplicates")
def duplicates(cid: str, response: Response, db: Session = Depends(get_db),
               actor=Depends(require_roles("officer"))):
    response.headers["Cache-Control"] = "private, no-store"
    return duplicate_resolution.preview(db, actor, cid)


@router.post("/cases/{cid}/resolve-group")
def resolve_group(cid: str, data: duplicate_resolution.Confirmation, db: Session = Depends(get_db),
                  actor=Depends(require_roles_with_csrf("officer"))):
    return duplicate_resolution.resolve(db, actor, cid, data)


@router.post("/cases/{cid}/claim")
def claim(cid: str, db: Session = Depends(get_db), actor=Depends(require_roles_with_csrf("officer"))):
    locked_case(db, cid, actor, claim=True)
    db.commit()
    return {"success": True}


class Assignment(BaseModel):
    department: str
    employee: str | None = None
    decline: bool = False
    reason: str | None = Field(default=None, max_length=120)


@router.post("/cases/{cid}/assign")
def assign(cid: str, data: Assignment, db: Session = Depends(get_db), actor=Depends(manager)):
    reason = " ".join((data.reason or "").split())
    if not data.decline and not reason:
        raise HTTPException(422, "A manual assignment reason is required.")
    if data.department not in DEPARTMENTS:
        raise HTTPException(422, "Unknown department.")
    officer = None
    if data.employee and not data.decline:
        account = db.query(Staff).filter_by(employee_id=data.employee).with_for_update().first()
        recipient = db.get(User, account.user_id) if account else None
        if (recipient and recipient.role == "officer" and recipient.is_active and recipient.is_registered_account
                and recipient.department_id == DEPARTMENTS[data.department][1]
                and not account.activation_hash and account.mfa_secret):
            officer = db.query(Officer).filter_by(user_id=account.user_id, department_id=data.department).with_for_update().first()
        if not officer:
            raise HTTPException(409, "Officer unavailable in this department.")
    case = locked_case(db, cid, actor)
    if data.decline:
        if not case.transfer_requested:
            raise HTTPException(409, "No pending transfer.")
        staff.log(db, actor, "declined", cid)
    else:
        if case.status in ("closed", "resolved", "rejected"):
            raise HTTPException(409, "Reopen the complaint before reassignment.")
        previous = case.official_department_id or "-"
        if case.assigned_officer:
            previous += " " + case.assigned_officer.account.employee_id
        escalation.assign(db, case, officer, datetime.now(timezone.utc))
        case.official_department_id = data.department
        case.department_id = DEPARTMENTS[data.department][1]
        case.assigned_officer_id = officer.officer_id if officer else None
        case.assigned_at = datetime.now(timezone.utc) if officer else None
        case.status = "assigned" if officer else "under_review"
        staff.log(db, actor, "assigned", cid, previous, destination(data.department, data.employee) + "\n" + reason)
    case.transfer_requested = False
    db.commit()
    return {"success": True}


@router.patch("/cases/{cid}/status")
def admin_status(cid: str, data: OfficerComplaintUpdateRequest, db: Session = Depends(get_db), actor=Depends(manager)):
    case = locked_case(db, cid, actor)
    update_status(db, actor, case, data)
    return {"success": True}


@router.post("/cases/{cid}/evidence")
def upload(cid: str, file: UploadFile, db: Session = Depends(get_db), actor=Depends(writer)):
    data = file.file.read(5 * 1024 * 1024 + 1)
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(413, "Maximum 5 MB.")
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        mime = "image/png"
    elif data.startswith(b"\xff\xd8\xff"):
        mime = "image/jpeg"
    else:
        raise HTTPException(422, "Expected PNG or JPEG.")
    locked_case(db, cid, actor)
    if db.query(Evidence.id).filter_by(complaint_id=cid).count() >= 5:
        raise HTTPException(409, "Five files already uploaded.")
    db.add(Evidence(complaint_id=cid, mime=mime, data=data, employee_id=db.get(Staff, actor.user_id).employee_id))
    staff.log(db, actor, "evidence", cid)
    db.commit()
    return {"success": True}


@router.get("/cases/{cid}/evidence/{index}")
def download(cid: str, index: int, db: Session = Depends(get_db), actor=Depends(reader)):
    locked_case(db, cid, actor)
    item = db.query(Evidence).filter_by(complaint_id=cid, id=index).first()
    if not item:
        raise HTTPException(404)
    suffix = "png" if item.mime == "image/png" else "jpg"
    return Response(item.data, media_type=item.mime, headers={
        "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store",
        "Content-Disposition": f'attachment; filename="evidence-{item.id}.{suffix}"'})


@router.get("/directory")
def directory(db: Session = Depends(get_db), actor=Depends(reader)):
    return [dict(code=row.department_id, slug=DEPARTMENTS[row.department_id][1], name=row.department_name,
                 scope=row.service_scope, jurisdiction=row.jurisdiction_mapping)
            for row in db.query(Department).order_by(Department.department_id)
            if row.department_id in DEPARTMENTS]


class DirectoryEdit(BaseModel):
    scope: str = Field(min_length=1, max_length=2000)
    jurisdiction: str = Field(min_length=1, max_length=2000)


@router.patch("/directory/{code}")
def edit_directory(code: str, data: DirectoryEdit, db: Session = Depends(get_db), actor=Depends(manager)):
    row = db.get(Department, code, with_for_update=True)
    if not row:
        raise HTTPException(404, "Department not found.")
    if not data.scope.strip() or not data.jurisdiction.strip():
        raise HTTPException(422, "Missing department information.")
    row.service_scope = data.scope.strip()
    row.jurisdiction_mapping = data.jurisdiction.strip()
    staff.log(db, actor, "directory", current=code)
    db.commit()
    return {"success": True}


class ResolutionReview(BaseModel, extra="forbid"):
    decision: Literal["verified", "rejected"]
    reason: str | None = Field(None, max_length=1500)


class PrivacyApproval(BaseModel, extra="forbid"):
    confirmed: StrictBool
    problem: str = Field(max_length=150)
    action: str = Field(max_length=32)
    summary: str = Field(max_length=150)


@router.get("/resolutions")
def resolution_history(response: Response, db: Session = Depends(get_db), actor=Depends(reader)):
    response.headers["Cache-Control"] = "no-store"
    return resolutions.history(db, actor)


@router.post("/cases/{cid}/resolutions/{rid}/review")
def review_resolution(cid: str, rid: UUID, data: ResolutionReview,
                      db: Session = Depends(get_db), actor=Depends(manager)):
    return resolutions.review(db, locked_case(db, cid, actor), actor, rid, data)


@router.post("/cases/{cid}/resolutions/{rid}/privacy")
def approve_privacy(cid: str, rid: UUID, data: PrivacyApproval,
                    db: Session = Depends(get_db), actor=Depends(manager)):
    return resolutions.review(db, locked_case(db, cid, actor), actor, rid, data, privacy=True)


@router.get("/cases/{cid}/recommendations")
def recommendations(cid: str, response: Response, background: BackgroundTasks,
                    db: Session = Depends(get_db), actor=Depends(reader)):
    response.headers["Cache-Control"] = "private, no-store"
    return rag_retrieval.recommendations(db, actor, cid, background)
