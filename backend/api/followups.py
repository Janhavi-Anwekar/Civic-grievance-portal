"""Only an authenticated owner or a guest proving mobile ownership may reply."""
from datetime import datetime, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from api.dependencies import require_roles, require_roles_with_csrf
from config.settings import get_settings
from db.session import get_db
from models.complaint import Complaint
from schemas.complaint import PublicTrackComplaintRequest
from services import auth_service, complaint_service, followups

router = APIRouter(prefix="/followups", tags=["Citizen follow-ups"])


class Reply(BaseModel):
    id: int
    answer: Literal["persists", "improved", "fixed"]


class Challenge(PublicTrackComplaintRequest):
    id: int


class Confirm(Challenge, Reply):
    otp: str = Field(pattern=r"^[0-9]{6}$")


def find(db, cid, owner=None, mobile=None, version=None):
    query = db.query(Complaint).filter_by(complaint_id=cid)
    if owner:
        query = query.filter_by(user_id=owner.user_id)
    case = (query.with_for_update() if version else query).first()
    if not case or (mobile and case.user.mobile_number != mobile):
        raise HTTPException(404, "Unavailable")
    row = followups.active(db).filter_by(complaint_id=cid)
    result = (row.with_for_update() if version else row).first()
    if case.status in ("resolved", "closed", "rejected"):
        result = None
    if version is not None and (not result or result.id != version or result.answer):
        raise HTTPException(409, "Refresh tracking")
    return result


def guest(db, data, request):
    complaint_service.track_complaint_public(db, get_settings(), data,
        client_ip=request.client.host if request.client else "unknown")
    return find(db, data.complaintId, mobile=data.mobileNumber, version=getattr(data, "id", None))


def save(db, row, data):
    row.answer = data.answer
    row.answered_at = datetime.now(timezone.utc)
    db.commit()
    return followups.view(row)


@router.get("/demo/{hours}")
def demo(hours: int, urgent: bool, actor=Depends(require_roles("admin"))):
    if not 0 <= hours <= 720:
        raise HTTPException(422, "Invalid time")
    return followups.demo(hours, urgent)


@router.post("/track")
def track(data: PublicTrackComplaintRequest, request: Request, db: Session = Depends(get_db)):
    return followups.view(guest(db, data, request))


@router.post("/otp")
def otp(data: Challenge, request: Request, db: Session = Depends(get_db)):
    row = guest(db, data, request)
    case = db.get(Complaint, row.complaint_id)
    return auth_service._issue_and_send_otp(db, get_settings(), case.user, data.mobileNumber, f"follow_{row.id}")


@router.post("/confirm")
def confirm(data: Confirm, request: Request, db: Session = Depends(get_db)):
    row = guest(db, data, request)
    auth_service._verify_otp_record(db, get_settings(), data.mobileNumber, data.otp, f"follow_{row.id}")
    return save(db, row, data)


@router.get("/inbox")
def inbox(db: Session = Depends(get_db), owner=Depends(require_roles("citizen"))):
    rows = followups.active(db).join(Complaint).filter(
        Complaint.user_id == owner.user_id, followups.Followup.answer.is_(None),
        Complaint.status.notin_(("resolved", "closed", "rejected")))
    return [dict(cid=row.complaint_id, check=followups.view(row)) for row in rows]


@router.get("/{cid}")
def current(cid: str, db: Session = Depends(get_db), owner=Depends(require_roles("citizen"))):
    return followups.view(find(db, cid, owner=owner))


@router.post("/{cid}/reply")
def reply(cid: str, data: Reply, db: Session = Depends(get_db),
          owner=Depends(require_roles_with_csrf("citizen"))):
    return save(db, find(db, cid, owner=owner, version=data.id), data)
