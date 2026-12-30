"""Local evidence is authoritative. Remote explanations never change case state."""
import hashlib
import json
import re
import unicodedata
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.dialects.postgresql import insert

from models.category import Category
from models.complaint import Complaint
from models.hotspot import HotspotReview
from models.staff import Officer
from services import resolutions
from services.staff import DEPARTMENTS, log

INFRA = {"C001", "C002", "C003", "C008", "C009"}
REPAIRS = {resolutions.ACTIONS[k] for k in ("repair", "replace", "restore", "clear")}
Language = Literal["en", "hi", "mr"]


class Decision(BaseModel, extra="forbid"):
    fingerprint: str = Field(pattern=r"^[0-9a-f]{64}$")
    decision: Literal["inspect", "dismiss"]


def normalize(value):
    text = unicodedata.normalize("NFKC", value or "").casefold()
    return " ".join(re.sub(r"[,.;:।]+", " ", text).split())


def site(case):
    address = normalize(case.location_address)
    if len(address) < 6 or len(address.split()) < 2 or address in {"not available", "not known"}:
        return None
    return tuple(map(normalize, (address, case.location_city, case.location_area, case.location_ward)))


def area(case):
    """Compare locality and city together. Never guess a neighbourhood from free text."""
    city, locality = normalize(case.location_city), normalize(case.location_area)
    if not city or not locality:
        # The current form uses one address. Accept an explicit site, locality, city layout.
        parts = [normalize(part) for part in case.location_address.split(",")]
        if len(parts) != 3 or not parts[0] or (city and city != parts[2]) or (locality and locality != parts[1]):
            return None
        locality, city = parts[1:]
    if min(len(city), len(locality)) < 3 or any(x in ("unknown", "not available") for x in (city, locality)):
        return None
    return city, locality


def eligible(case, category):
    return (category and not category.sensitive and not category.identity_hiding
            and case.category_id in resolutions.PROBLEMS and not case.transfer_requested
            and case.status != "rejected" and category.responsible_department_id == case.official_department_id
            and case.official_department_id in DEPARTMENTS
            and case.department_id == DEPARTMENTS[case.official_department_id][1]
            and (category.category, category.subcategory) == (case.category, case.subcategory))


def evidence(db, case, category, cutoff):
    # Never embed free-form text, street addresses or staff notes.
    action = None
    repaired = None
    if case.status in resolutions.FINAL:
        approved = resolutions.approved_text(db, case)
        if approved and approved["resolution"] in REPAIRS:
            row = resolutions.latest(db, case)
            if case.created_at <= row.resolved_at < cutoff:
                action, repaired = approved["resolution"], row.resolved_at.isoformat()
    return dict(complaint_id=case.complaint_id, category_id=case.category_id, category=category.category,
                subcategory=category.subcategory, department_id=case.official_department_id,
                description=resolutions.PROBLEMS[case.category_id], submitted_at=case.created_at.isoformat(),
                resolved_at=repaired, resolution=action, resolution_verified=bool(action),
                status=case.status, source="genuine_complaint")


def snapshot(db, actor, cid):
    case = db.get(Complaint, cid)
    if not case:
        raise HTTPException(404, "Unknown complaint")
    if actor.role == "officer":
        officer = db.query(Officer).filter_by(user_id=actor.user_id).first()
        if (not officer or officer.escalation_level != case.escalation_level or officer.officer_id != case.assigned_officer_id
                or actor.department_id != case.department_id or officer.department_id != case.official_department_id):
            raise HTTPException(403, "Assigned officer required")
    elif actor.role != "admin":
        raise HTTPException(403, "Staff only")
    location = site(case)
    category = db.get(Category, case.category_id) if case.category_id else None
    if not eligible(case, category) or not location or case.status in resolutions.FINAL:
        return [], [], False
    codes = INFRA if actor.role == "admin" and case.category_id in INFRA else {case.category_id}
    query = db.query(Complaint, Category).join(Category, Complaint.category_id == Category.category_id).filter(
        Complaint.category_id.in_(codes), Complaint.created_at >= case.created_at - timedelta(days=365),
        Complaint.created_at <= case.created_at, Complaint.complaint_id != cid,
        Complaint.status != "rejected", Complaint.transfer_requested.is_(False),
        Category.sensitive.is_(False), Category.identity_hiding.is_(False))
    if actor.role == "officer":
        query = query.filter(Complaint.official_department_id == officer.department_id,
                             Complaint.department_id == actor.department_id,
                               Complaint.escalation_level == officer.escalation_level)
        if officer.escalation_level:
            query = query.filter(Complaint.assigned_officer_id == officer.officer_id)
    matches, related = [], []
    locality = area(case)
    for other, cat in query.order_by(Complaint.created_at.desc(), Complaint.complaint_id).yield_per(100):
        if not eligible(other, cat):
            continue
        same_site = site(other) == location
        if not same_site and (not locality or area(other) != locality):
            continue
        # Neighbouring reports provide context only. They cannot establish a
        # repeat failure of this asset or count as duplicates of this report.
        target = matches if same_site and other.category_id == case.category_id else related
        if len(target) < 31:
            entry = evidence(db, other, cat, case.created_at)
            if not same_site:
                entry["nearby"] = True
            target.append(entry)
        if len(matches) > 30:
            break
    truncated = len(matches) > 30
    matches = matches[:30]
    related = related[:30-len(matches)]
    matches.reverse()
    matches.append(evidence(db, case, category, case.created_at))
    return matches, related, truncated


def analyze(rows, related=(), truncated=False):
    groups = []
    ambiguous = False
    repair = None
    for row in rows:
        date = datetime.fromisoformat(row["submitted_at"])
        if not groups or (repair and repair < date):
            groups.append([])
            repair = None
        elif date - datetime.fromisoformat(groups[-1][0]["submitted_at"]) > timedelta(hours=72):
            ambiguous = True
        groups[-1].append(row)
        if row["resolved_at"]:
            repaired = datetime.fromisoformat(row["resolved_at"])
            repair = max(repair, repaired) if repair else repaired
    count = len(groups)
    if not rows or ambiguous or truncated:
        kind = "insufficient_evidence"
    elif count >= 3 and rows[-1]["category_id"] in {"C001", "C002", "C003", "C008"} and any(
            r["category_id"] in {"C001", "C002", "C003", "C008"} and r["category_id"] != rows[-1]["category_id"]
            for r in related):
        kind = "possible_hotspot"
    elif count >= 2:
        kind = "recurring_problem"
    elif len(rows) > 1:
        kind = "duplicate_reports"
    else:
        kind = "single_incident"

    def citation(row):
        return {k: row[k] for k in ("complaint_id", "category_id", "department_id", "submitted_at", "resolved_at")}

    return dict(classification=kind, report_count=len(rows),
                distinct_incident_count=None if ambiguous or truncated else count,
                groups=[[citation(r) for r in group] for group in groups],
                related=[dict(citation(r), nearby=r.get("nearby", False)) for r in related], truncated=truncated,
                pipe=bool(rows and rows[-1]["category_id"] == "C003"))


def comparison():
    # In-memory examples only. Never persist or send to the AI service.
    result = []
    for days in ((0, 1, 2), (0, 65, 160)):
        rows = []
        for n, day in enumerate(days):
            date = datetime(2026, 1, 10, 9, tzinfo=timezone.utc) + timedelta(days=day)
            repair = date + timedelta(days=5) if days[1] > 3 and n < 2 else None
            rows.append(dict(complaint_id=f"DEMO-{days[1]}-{n+1}", category_id="C003", department_id="D002",
                             submitted_at=date.isoformat(), resolved_at=repair.isoformat() if repair else None))
        result.append(dict(analyze(rows), demo=True))
    return result


def current(db, actor, cid):
    rows, related, truncated = snapshot(db, actor, cid)
    finding = analyze(rows, related, truncated)
    signature = json.dumps([cid, site(db.get(Complaint, cid)), rows, related, truncated], sort_keys=True).encode()
    fingerprint = hashlib.sha256(signature).hexdigest()
    saved = db.get(HotspotReview, fingerprint)
    return dict(finding, fingerprint=fingerprint, decision=saved.decision if saved else None), rows, related


def review(db, actor, cid, data):
    from services.cases import locked_case
    locked_case(db, cid, actor)
    finding, _, _ = current(db, actor, cid)
    if (data.fingerprint != finding["fingerprint"]
            or finding["classification"] not in ("recurring_problem", "possible_hotspot")):
        raise HTTPException(409, "Refresh evidence")
    saved = db.execute(insert(HotspotReview).values(
        complaint_id=cid, fingerprint=data.fingerprint, finding=finding, decision=data.decision,
        reviewed_by=actor.user_id, reviewed_at=datetime.now(timezone.utc)
    ).on_conflict_do_nothing().returning(HotspotReview.fingerprint)).scalar()
    if not saved:
        raise HTTPException(409, "Already reviewed")
    log(db, actor, "hotspot_" + data.decision, cid, current=finding["classification"])
    db.commit()
    return dict(finding, decision=data.decision)
