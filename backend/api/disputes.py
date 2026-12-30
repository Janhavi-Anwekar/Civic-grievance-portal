"""Owner-only disputes or OTP confirmation bound to the tracked resolution."""
from hashlib import sha256

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy.orm import Session

from api.dependencies import require_roles_with_csrf
from config.settings import get_settings
from db.session import get_db
from models.complaint import Complaint
from schemas.complaint import PublicTrackComplaintRequest
from services import auth_service, complaint_service, escalation, resolutions

router = APIRouter(prefix="/complaints", tags=["Disputes"])


class Dispute(BaseModel):
    version: AwareDatetime
    reason: str = Field(min_length=5, max_length=600)


class Challenge(PublicTrackComplaintRequest):
    version: AwareDatetime


class Confirm(Challenge, Dispute):
    otp: str = Field(pattern=r"^[0-9]{6}$")


def tracked(db, data, request):
    settings = get_settings()
    complaint_service.track_complaint_public(db, settings, data,
        client_ip=request.client.host if request.client else "unknown")
    case = db.query(Complaint).filter_by(complaint_id=data.complaintId).with_for_update().one()
    if (case.status not in resolutions.FINAL or case.updated_at != data.version
            or case.user.mobile_number != data.mobileNumber):
        raise HTTPException(409, "Refresh tracking information.")
    tag = case.complaint_id + ":" + case.updated_at.isoformat()
    return case, "dispute_" + sha256(tag.encode()).hexdigest()[:24]


@router.post("/dispute/request-otp")
def request_code(data: Challenge, request: Request, db: Session = Depends(get_db)):
    case, purpose = tracked(db, data, request)
    return auth_service._issue_and_send_otp(db, get_settings(), case.user, data.mobileNumber, purpose)


@router.post("/dispute/confirm")
def verify(data: Confirm, request: Request, db: Session = Depends(get_db)):
    case, purpose = tracked(db, data, request)
    auth_service._verify_otp_record(db, get_settings(), data.mobileNumber, data.otp, purpose)
    return escalation.dispute(db, case, data.reason, data.version)


@router.post("/{cid}/dispute")
def signed_in(cid: str, data: Dispute, db: Session = Depends(get_db),
              citizen=Depends(require_roles_with_csrf("citizen"))):
    case = db.query(Complaint).filter_by(complaint_id=cid, user_id=citizen.user_id).with_for_update().first()
    if not case:
        raise HTTPException(404, "Complaint unavailable.")
    return escalation.dispute(db, case, data.reason, data.version)
