from datetime import datetime, timezone

from fastapi import HTTPException

from models.complaint import Complaint
from models.staff import Officer
from services.staff import log
from services.resolutions import FINAL, record_transition


def locked_case(db, cid, actor, claim=False):
    officer = None
    if actor.role == "officer":
        officer = db.query(Officer).filter_by(user_id=actor.user_id).with_for_update().first()
        if not officer:
            raise HTTPException(403, "Missing officer profile.")
    case = db.query(Complaint).filter_by(complaint_id=cid).with_for_update().first()
    if not case:
        raise HTTPException(404, "Complaint not found.")
    if officer:
        if officer.department_id != case.official_department_id or actor.department_id != case.department_id:
            raise HTTPException(403, "Outside assigned department.")
        if claim:
            if case.assigned_officer_id or case.status in ("closed", "resolved", "rejected"):
                raise HTTPException(409, "Complaint unavailable.")
            case.assigned_officer_id = officer.officer_id
            case.assigned_at = datetime.now(timezone.utc)
            log(db, actor, "claimed", cid, case.status, "assigned")
            case.status = "assigned"
        elif case.assigned_officer_id != officer.officer_id:
            raise HTTPException(409, "Only the assigned officer can update this complaint.")
    return case


def update_status(db, actor, case, payload):
    if payload.forwardToCoordination:
        if case.transfer_requested or case.status in ("closed", "resolved", "rejected"):
            raise HTTPException(409, "Transfer unavailable.")
        case.transfer_requested = True
        action = "requested"
    else:
        if case.transfer_requested:
            raise HTTPException(409, "Transfer awaiting review.")
        action = "status"
    previous = case.status
    if not payload.forwardToCoordination:
        if previous in FINAL or payload.status in FINAL:
            description = payload.resolutionDescription
            if description is None:
                description = payload.officerNotes  # Legacy status forms.
            record_transition(db, actor, case, payload.status, (description or "").strip())
        case.status = payload.status
    if payload.officerNotes is not None and case.status not in FINAL:
        case.officer_notes = payload.officerNotes
    log(db, actor, action, case.complaint_id, previous, case.status)
    db.commit()
    db.refresh(case)
    return case
