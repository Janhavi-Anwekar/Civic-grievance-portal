from datetime import datetime, timezone

from fastapi import HTTPException

from models.category import Category
from models.complaint import Complaint
from models.complaint_resolution import ComplaintResolution as Resolution
from models.department import Department
from models.staff import Officer
from services.staff import log

FINAL = ("resolved", "closed")

# Only these literal summaries can enter the approved text. No case text interpolation.
PROBLEMS = {
    "C001": "Road potholes", "C002": "Damaged footpath",
    "C003": "Water pipeline leak", "C004": "Irregular water supply",
    "C005": "Water quality concern", "C006": "Missed waste collection",
    "C007": "Open dumping", "C008": "Blocked drainage",
    "C009": "Streetlight failure", "C011": "Health centre facility issue",
    "C012": "Unsafe public sanitation", "C013": "Delayed certificate or record service",
    "C014": "Land record correction", "C015": "Gram panchayat service issue",
    "C016": "Public space maintenance", "C019": "Delayed welfare application",
    "C020": "School infrastructure issue", "C021": "Transport facility issue",
    "C022": "Agricultural extension service request", "C023": "Irrigation maintenance",
    "C024": "Veterinary service access", "C025": "Ration shop service issue",
    "C027": "Flood or storm damage", "C028": "Incorrect complaint routing",
    "C029": "Repeated complaint",
}
ACTIONS = {
    "repair": "Repaired damaged infrastructure and checked its condition.",
    "replace": "Replaced the faulty component and tested operation.",
    "clear": "Cleared the blockage and checked drainage.",
    "collect": "Collected the waste and cleaned the site.",
    "restore": "Restored service and checked availability.",
    "correct": "Corrected the record and checked the updated entry.",
    "process": "Completed the pending service request.",
}


def latest(db, case):
    return db.query(Resolution).filter_by(complaint_id=case.complaint_id).order_by(
        Resolution.resolution_version.desc()).first()


def record_transition(db, actor, case, status, description):
    # Caller holds the complaint lock through commit, including version allocation.
    current = latest(db, case)
    now = datetime.now(timezone.utc)
    if status in FINAL:
        if not description:
            raise HTTPException(422, "Resolution remarks required.")
        if (current and current.verification_status in ("verified", "pending")
                and current.resolution_description == description and case.status in FINAL):
            return
    if current and current.verification_status in ("pending", "verified"):
        current.verification_status = "invalidated"
        current.invalidated_at = now
        if actor is not None:  # Citizen disputes have their own escalation event.
            log(db, actor, "resolution_invalidated", case.complaint_id)
    case.resolved_at = now if status in FINAL else None
    if status in FINAL:
        db.add(Resolution(
            complaint_id=case.complaint_id, resolution_description=description,
            resolution_version=current.resolution_version + 1 if current else 1,
            resolved_by=actor.user_id, resolved_at=now,
            resolving_officer_id=case.assigned_officer_id if actor.role == "officer" else None,
            category_id=case.category_id, department_id=case.official_department_id,
        ))


def active(case, row):
    return (case.status in FINAL and not case.transfer_requested and row.resolved_at is not None
            and case.resolved_at == row.resolved_at and row.invalidated_at is None
            and bool(row.resolution_description.strip()))


def problem_for_review(db, case, row):
    if (not active(case, row) or row.verification_status != "verified"
            or not row.verified_by or row.verified_by == row.resolved_by or not row.verified_at
            or not row.category_id or row.category_id != case.category_id
            or not row.department_id or row.department_id != case.official_department_id):
        return None
    category = db.get(Category, row.category_id)
    if (not category or category.sensitive or category.identity_hiding
            or category.responsible_department_id != row.department_id
            or not db.get(Department, row.department_id)):
        return None
    return PROBLEMS.get(row.category_id)


def approved_text(db, case):
    """Internal eligibility gate. Never return raw text, notes, identifiers or evidence."""
    row = latest(db, case)
    if not row or not row.privacy_approved_at or not row.privacy_approved_by:
        return None
    problem = problem_for_review(db, case, row)
    if (not problem or row.privacy_approved_by == row.resolved_by
            or row.sanitized_problem != problem or row.sanitized_resolution not in ACTIONS.values()):
        return None
    return {"problem": problem, "resolution": row.sanitized_resolution}


def review(db, case, actor, rid, data, *, privacy=False):
    row = latest(db, case)
    if actor.role != "admin" or (row and row.resolved_by == actor.user_id):
        raise HTTPException(403, "Independent administrator required.")
    if not row or row.resolution_id != rid or not active(case, row):
        raise HTTPException(409, "Resolution no longer current.")
    now = datetime.now(timezone.utc)
    if privacy:
        # Serialize final approval with concurrent policy changes.
        for model, key in ((Category, row.category_id), (Department, row.department_id)):
            if key:
                db.get(model, key, populate_existing=True, with_for_update={"read": True})
        problem = problem_for_review(db, case, row)
        if not problem or row.privacy_approved_at:
            raise HTTPException(409, "Privacy approval unavailable.")
        if (not data.confirmed or data.problem != problem or data.action not in ACTIONS
                or data.summary != ACTIONS[data.action]):
            raise HTTPException(422, "Confirm both approved summaries.")
        row.sanitized_problem = problem
        row.sanitized_resolution = ACTIONS[data.action]
        row.privacy_approved_by, row.privacy_approved_at = actor.user_id, now
        action = "privacy_approved"
    else:
        if row.verification_status != "pending":
            raise HTTPException(409, "Review already completed.")
        if data.decision == "rejected":
            reason = (data.reason or "").strip()
            if not reason:
                raise HTTPException(422, "Rejection reason required.")
            row.rejection_reason = reason
            row.rejected_by, row.rejected_at = actor.user_id, now
        else:
            row.verified_by, row.verified_at = actor.user_id, now
        row.verification_status = data.decision
        action = "resolution_" + data.decision
    log(db, actor, action, case.complaint_id)
    if privacy:
        from services.rag_queue import project
        db.flush()
        project(db, case.complaint_id)
    db.commit()
    return {"ok": True}


def history(db, actor):
    query = db.query(Resolution, Complaint).join(
        Complaint, Complaint.complaint_id == Resolution.complaint_id)
    admin = actor.role == "admin"
    if not admin:
        query = query.join(Officer, Officer.officer_id == Complaint.assigned_officer_id).filter(
            Officer.user_id == actor.user_id, Officer.department_id == Complaint.official_department_id,
            Complaint.escalation_level == Officer.escalation_level, Complaint.department_id == actor.department_id)
    rows = []
    seen = set()
    for row, case in query.order_by(Resolution.complaint_id, Resolution.resolution_version.desc()):
        independent = (admin and row.resolved_by != actor.user_id
                       and case.complaint_id not in seen and active(case, row))
        seen.add(case.complaint_id)
        rows.append(dict(
            id=row.resolution_id, complaintId=case.complaint_id, version=row.resolution_version,
            description=row.resolution_description, timestamp=row.resolved_at,
            status=row.verification_status, reason=row.rejection_reason,
            canReview=independent and row.verification_status == "pending",
            problem=problem_for_review(db, case, row) if independent and not row.privacy_approved_at else None,
            sanitizedProblem=row.sanitized_problem, sanitizedResolution=row.sanitized_resolution,
        ))
    return {"rows": rows, "actions": ACTIONS if admin else {}}
