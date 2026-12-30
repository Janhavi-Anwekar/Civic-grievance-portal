"""Officer-confirmed duplicate resolution. All participants keep their own history."""
from datetime import timedelta
from typing import Literal

from fastapi import HTTPException
from pydantic import AwareDatetime, BaseModel, Field

from models.category import Category
from models.incident import Member
from models.complaint import Complaint
from schemas.complaint import OfficerComplaintUpdateRequest
from services import hotspots
from services.cases import locked_case, stage_status
from services.resolutions import FINAL
from services.staff import log

WINDOW = timedelta(hours=72)


class Confirmation(BaseModel, extra="forbid"):
    status: Literal["resolved", "closed"]
    resolutionDescription: str = Field(min_length=1, max_length=1500)
    primaryUpdatedAt: AwareDatetime
    confirmed: dict[str, AwareDatetime] = Field(min_length=1, max_length=30)


def conflict():
    raise HTTPException(409, "DUPLICATES_CHANGED")


def candidates(db, primary):
    current = db.get(Member, primary.complaint_id)
    if current and current.state in ("pending", "excluded"):
        return {}
    if current:
        rows = db.query(Complaint).join(Member, Complaint.complaint_id == Member.complaint_id).filter(
            Member.incident_id == current.incident_id, Complaint.complaint_id != primary.complaint_id,
            Complaint.official_department_id == primary.official_department_id,
            Complaint.department_id == primary.department_id, Complaint.category_id == primary.category_id,
            Complaint.escalation_level == primary.escalation_level, Complaint.transfer_requested.is_(False),
            Complaint.needs_intervention.is_(False), Complaint.status.notin_((*FINAL, "rejected")),
            (Complaint.assigned_officer_id.is_(None)) | (Complaint.assigned_officer_id == primary.assigned_officer_id))
        if primary.status in FINAL or primary.transfer_requested:
            return {}
        return {r.complaint_id: r for r in rows}
    site = hotspots.site(primary)
    category = db.get(Category, primary.category_id) if primary.category_id else None
    if not site or primary.status in FINAL or not hotspots.eligible(primary, category):
        return {}
    start, end = primary.created_at - WINDOW, primary.created_at + WINDOW
    rows = db.query(Complaint).filter(
        Complaint.complaint_id != primary.complaint_id,
        Complaint.category_id == primary.category_id,
        Complaint.official_department_id == primary.official_department_id,
        Complaint.department_id == primary.department_id,
        Complaint.created_at <= end,
        (Complaint.created_at >= start) | (Complaint.resolved_at >= start),
    ).order_by(Complaint.created_at)
    same_site = [r for r in rows.filter(~Complaint.complaint_id.in_(db.query(Member.complaint_id)))
                 if hotspots.site(r) == site]
    # Even an unverified intervening resolution warrants separate manual review.
    boundaries = [r.resolved_at for r in same_site if r.status in FINAL and r.resolved_at]
    found = {}
    for row in same_site:
        if (row.status in FINAL or row.needs_intervention or row.escalation_level != primary.escalation_level
                or not hotspots.eligible(row, category)
                or row.assigned_officer_id not in (None, primary.assigned_officer_id)):
            continue
        first, last = sorted((row.created_at, primary.created_at))
        if last - first <= WINDOW and not any(first <= date < last for date in boundaries):
            found[row.complaint_id] = row
    return found


def preview(db, actor, cid):
    primary = locked_case(db, cid, actor)
    return dict(primaryUpdatedAt=primary.updated_at, items=[
        dict(id=r.complaint_id, updatedAt=r.updated_at, submittedAt=r.created_at,
             unassigned=r.assigned_officer_id is None)
        for r in candidates(db, primary).values()
    ])


def resolve(db, actor, cid, data):
    if cid in data.confirmed:
        conflict()
    primary = locked_case(db, cid, actor)
    if primary.updated_at != data.primaryUpdatedAt:
        conflict()
    # Lock before checking eligibility, ownership, transfer state and task completion.
    locked = db.query(Complaint).filter(Complaint.complaint_id.in_(data.confirmed),
        Complaint.official_department_id == primary.official_department_id,
        Complaint.department_id == primary.department_id,
        (Complaint.assigned_officer_id.is_(None)) | (Complaint.assigned_officer_id == primary.assigned_officer_id)
    ).order_by(Complaint.complaint_id).with_for_update().all()
    allowed = candidates(db, primary)
    if len(locked) != len(data.confirmed) or any(
            r.complaint_id not in allowed or r.updated_at != data.confirmed[r.complaint_id] for r in locked):
        conflict()
    dates = [r.created_at for r in [primary, *locked]]
    if max(dates) - min(dates) > WINDOW:
        conflict()
    update = OfficerComplaintUpdateRequest(status=data.status, resolutionDescription=data.resolutionDescription)
    for row in [primary, *locked]:
        if row is not primary:
            locked_case(db, row.complaint_id, actor, claim=row.assigned_officer_id is None)
        stage_status(db, actor, row, update)
        log(db, actor, "group_resolution", row.complaint_id, cid, data.status)
    db.commit()
    return {"count": len(locked) + 1}
