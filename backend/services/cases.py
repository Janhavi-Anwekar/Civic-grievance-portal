from datetime import datetime, timezone

from fastapi import HTTPException

from models.complaint import Complaint
from models.case_task import Task
from models.staff import Officer
from services.staff import log
from services import escalation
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
        if case.escalation_level != officer.escalation_level or (claim and officer.escalation_level != 0):
            raise HTTPException(403, "Outside responsibility level.")
        if claim:
            if case.assigned_officer_id or case.status in ("closed", "resolved", "rejected"):
                raise HTTPException(409, "Complaint unavailable.")
            if case.needs_intervention:
                raise HTTPException(409, "Administrator intervention required.")
            now = datetime.now(timezone.utc)
            escalation.assign(db, case, officer, now)
            case.assigned_officer_id = officer.officer_id
            case.assigned_at = now
            from services.assignment import destination
            log(db, actor, "claimed", cid, destination(case.official_department_id),
                destination(case.official_department_id, officer.account.employee_id))
            case.status = "assigned"
        elif case.assigned_officer_id != officer.officer_id:
            raise HTTPException(409, "Only the assigned officer can update this complaint.")
    return case


def stage_status(db, actor, case, payload):
    # Do not let a late resolution race the next deadline poll, including group submissions.
    if (case.status not in escalation.TERMINAL and not case.needs_intervention
            and case.service_due_at and case.service_due_at <= datetime.now(timezone.utc)):
        raise HTTPException(409, "DEADLINE_PASSED")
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
        if payload.status in (*FINAL, "rejected") and db.query(Task).filter(
                Task.complaint_id == case.complaint_id, Task.status != "completed").first():
            raise HTTPException(409, "TASKS_INCOMPLETE")
        if previous in FINAL or payload.status in FINAL:
            description = payload.resolutionDescription
            if description is None:
                description = payload.officerNotes  # Legacy status forms.
            record_transition(db, actor, case, payload.status, (description or "").strip())
        if previous in escalation.TERMINAL and payload.status not in escalation.TERMINAL:
            now = datetime.now(timezone.utc)
            escalation.event(db, case, "reopen", now, case.escalation_level, case.assigned_officer_id,
                             now + escalation.period(db, case), intervention=case.needs_intervention)
        from services import followups
        followups.transition(db, case, payload.status)
        case.status = payload.status
    if payload.officerNotes is not None and case.status not in FINAL:
        case.officer_notes = payload.officerNotes
    log(db, actor, action, case.complaint_id, previous, case.status)


def update_status(db, actor, case, payload):
    stage_status(db, actor, case, payload)
    db.commit()
    db.refresh(case)
    return case
