"""Complaint-level deadlines. Callers serialize changes with a complaint row lock."""
import asyncio
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from fastapi import HTTPException

from db.session import get_session_factory
from models.category import Category
from models.complaint import Complaint
from models.complaint_resolution import ComplaintResolution
from models.escalation import Escalation
from models.staff import Activity, Officer, Staff
from models.user import User
from services import grievance_guard, resolutions

TERMINAL = (*resolutions.FINAL, "rejected")


def period(db, case):
    category = db.get(Category, case.category_id) if case.category_id else None
    return timedelta(days=category.sla_days if category else 7)


def next_step(level, now, interval):
    if level >= 2:
        return 2, None
    return level + 1, now + interval


def event(db, case, cause, now, level, owner, due, key=None, reason=None, intervention=False):
    db.add(Escalation(complaint_id=case.complaint_id, trigger_key=key or str(uuid4()),
                      cause=cause, reason=reason, occurred_at=now,
                      previous_level=case.escalation_level, level=level,
                      previous_owner=case.assigned_officer_id, owner=owner,
                      previous_due=case.service_due_at, next_due=due, intervention=intervention))
    case.escalation_level = level
    case.service_due_at = due
    case.needs_intervention = intervention


def assign(db, case, officer, now):
    if officer and officer.escalation_level != case.escalation_level:
        raise HTTPException(409, "Select an officer at the required level.")
    if case.escalation_level and not officer:
        raise HTTPException(409, "An escalated complaint requires a named officer.")
    due = case.service_due_at
    if not due or case.needs_intervention:
        due = now + period(db, case)
    event(db, case, "assignment", now, case.escalation_level,
          officer.officer_id if officer else None, due)


def release(db, case, now):
    event(db, case, "assignment", now, case.escalation_level, None, case.service_due_at,
          intervention=bool(case.escalation_level or case.needs_intervention))


def advance(db, case, cause, now, reason=None):
    old = case.assigned_officer_id
    level, due = next_step(case.escalation_level, now, period(db, case))
    if cause == "dispute":
        key = "dispute:" + case.updated_at.isoformat()
        resolutions.record_transition(db, None, case, "under_review", "")
    else:
        key = "deadline:" + case.service_due_at.isoformat()
    owner = None
    if due and case.official_department_id and case.department_id:
        candidates = db.query(Officer).join(Staff, Staff.user_id == Officer.user_id).join(
            User, User.user_id == Officer.user_id).filter(
            Officer.department_id == case.official_department_id, Officer.escalation_level == level,
            User.department_id == case.department_id, User.role == "officer", User.is_active.is_(True),
            Staff.activation_hash.is_(None), Staff.mfa_secret.isnot(None))
        if old:
            candidates = candidates.filter(Officer.officer_id != old)
        winner = candidates.order_by(Staff.employee_id).with_for_update(of=Officer, skip_locked=True).first()
        if not winner and candidates.first():
            # A concurrent officer update holds the eligible row. Retry rather than
            # falsely reporting that the department has no supervisor.
            if cause == "deadline":
                return False
            raise HTTPException(409, "Assignment changing. Please retry.")
        owner = winner.officer_id if winner else None
    from services.assignment import destination
    previous = db.get(Officer, old).account.employee_id if old else None
    current = winner.account.employee_id if owner else None
    db.add(Activity(employee_id="SYSTEM", complaint_id=case.complaint_id,
                    action="escalation_assigned" if owner else "escalation_waiting",
                    previous=destination(case.official_department_id, previous),
                    current=destination(case.official_department_id, current)))
    event(db, case, cause, now, level, owner, due, key, reason, not owner)
    case.assigned_officer_id = owner
    case.assigned_at = now if owner else None
    case.status = "assigned" if owner else "under_review"
    return True


def dispute(db, case, reason, version):
    if case.status not in resolutions.FINAL or case.updated_at != version:
        raise HTTPException(409, "Resolution has changed.")
    text, reasons = grievance_guard.scan(reason)
    if len(text.strip()) < 5:
        raise HTTPException(422, "Please describe the unresolved issue.")
    if reasons:
        grievance_guard.audit("dispute", reasons, "filtered", case.complaint_id, db)
    advance(db, case, "dispute", datetime.now(timezone.utc), text.strip())
    db.commit()
    return {"status": case.status, "level": case.escalation_level, "intervention": case.needs_intervention}


def sweep(now=None):
    now = now or datetime.now(timezone.utc)
    with get_session_factory().begin() as db:
        rows = db.query(Complaint).filter(Complaint.status.notin_(TERMINAL),
            Complaint.needs_intervention.is_(False), Complaint.service_due_at <= now
        ).order_by(Complaint.service_due_at).limit(100).with_for_update(skip_locked=True).all()
        return sum(advance(db, case, "deadline", now) for case in rows)


@asynccontextmanager
async def lifespan(app):
    stop = asyncio.Event()

    from services import followups

    async def poll():
        while not stop.is_set():
            try:
                await asyncio.to_thread(followups.sweep)
            except Exception as exc:
                logging.getLogger(__name__).error("Reminder check failed: %s", type(exc).__name__)
            try:
                await asyncio.to_thread(sweep)
            except Exception as exc:
                logging.getLogger(__name__).error("Deadline check failed: %s", type(exc).__name__)
            try:
                await asyncio.wait_for(stop.wait(), 30)
            except asyncio.TimeoutError:
                pass

    worker = asyncio.create_task(poll())
    try:
        yield
    finally:
        stop.set()
        await worker


def dashboard(db, actor):
    query = db.query(Complaint)
    admin = actor.role == "admin"
    if not admin:
        query = query.join(Officer, Officer.officer_id == Complaint.assigned_officer_id).filter(
            Officer.user_id == actor.user_id, Officer.department_id == Complaint.official_department_id,
            Complaint.escalation_level == Officer.escalation_level, Complaint.department_id == actor.department_id)
    cases = query.all()
    by_id = {case.complaint_id: case for case in cases}
    from services import followups
    checks = {r.complaint_id: followups.view(r) for r in followups.active(db).filter(
        followups.Followup.complaint_id.in_(by_id.keys()))}
    histories = {cid: [] for cid in by_id}
    employees = dict(db.query(Officer.officer_id, Staff.employee_id).join(
        Staff, Staff.user_id == Officer.user_id).all())
    for e in db.query(Escalation).filter(Escalation.complaint_id.in_(by_id.keys())).order_by(Escalation.id):
        histories[e.complaint_id].append(dict(cause=e.cause, at=e.occurred_at, level=e.level,
            previous=e.previous_level, owner=employees.get(e.owner), priorOwner=employees.get(e.previous_owner),
            before=e.previous_due, due=e.next_due, intervention=e.intervention,
            reason=grievance_guard.redact(e.reason, by_id[e.complaint_id].user) if e.reason else None))
    for r in db.query(ComplaintResolution).filter(ComplaintResolution.complaint_id.in_(by_id.keys())):
        histories[r.complaint_id].append(dict(cause="resolved", at=r.resolved_at))
    return [dict(cid=c.complaint_id, followup=checks.get(c.complaint_id), created=c.created_at, level=c.escalation_level,
                 owner=employees.get(c.assigned_officer_id), due=c.service_due_at,
                 intervention=c.needs_intervention, active=c.status not in TERMINAL,
                 events=sorted(histories[c.complaint_id], key=lambda e:e["at"])) for c in cases]


def demo(step):
    # No database, global clock or live complaint IDs. Same escalation policy as sweep/dispute.
    start = datetime(2026, 1, 1, 9, tzinfo=timezone.utc)
    interval = timedelta(days=3)
    now, due, level = start + timedelta(days=1), start + interval, 0
    events = [dict(cause="resolved", at=now, level=0, owner="DEMO-1", due=due)]
    for i in range(step):
        now = now + timedelta(hours=1) if i == 0 else due + timedelta(minutes=1)
        before, previous = due, level
        level, due = next_step(level, now, interval)
        events.append(dict(at=now, cause="deadline" if i else "dispute", previous=previous,
                           priorOwner=f"DEMO-{previous+1}", before=before, level=level, due=due,
                           owner=f"DEMO-{level+1}" if due else None, intervention=not due))
    return dict(cid="DEMO-SLA-001", created=start, level=level, due=due, owner=events[-1]["owner"],
                now=now, events=events, active=bool(step), intervention=not due)
