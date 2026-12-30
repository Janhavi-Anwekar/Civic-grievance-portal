"""Durable incident membership; independent of individual complaint status and resolution."""
from collections import defaultdict
from datetime import timedelta
import logging
from typing import Literal
from uuid import UUID, uuid4

from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import noload

from config.settings import get_settings
from db.session import get_session_factory
from models.category import Category
from models.complaint import Complaint
from models.incident import Member, Decision
from services import incident_match as match
from services.cases import locked_case
from services.hotspots import area
from services.department_ids import DEPARTMENTS
from services.escalation import TERMINAL

log = logging.getLogger(__name__)


class Review(BaseModel, extra="forbid"):
    action: Literal["link", "dismiss", "separate"]
    incident: UUID
    candidate: UUID | None = None
    revision: int = Field(ge=1)


def eligible(db, case):
    code = case.official_department_id
    if code not in DEPARTMENTS or case.department_id != DEPARTMENTS[code][1] or case.transfer_requested:
        return False
    if not case.category_id:
        return code == "D005" and match.concept(case) == "outage"
    category = db.get(Category, case.category_id)
    return bool(category and category.responsible_department_id == code and not category.sensitive
                and not category.identity_hiding)


def same_scope(case):
    return (Complaint.official_department_id == case.official_department_id,
            Complaint.department_id == case.department_id,
            Complaint.category_id == case.category_id,
            Complaint.transfer_requested.is_(False))


def lock(db, case):
    # Shared by registration and review. PostgreSQL READ COMMITTED takes a
    # fresh snapshot for the candidate query after the preceding commit.
    db.execute(text("SELECT pg_advisory_xact_lock(17321, hashtext(:scope))"),
               {"scope": case.official_department_id or "unknown"})


def record(db, m, action, evidence, target=None, actor=None):
    previous = m.incident_id
    if action in ("automatic", "linked"):
        m.incident_id = target
    if action == "separated":
        m.incident_id = uuid4()
    m.state = action
    m.candidate = target if action == "review" else None
    m.revision += 1
    m.evidence = evidence
    db.add(Decision(complaint_id=m.complaint_id, previous_id=previous, incident_id=m.incident_id,
                    candidate=target, action=action, evidence=evidence, actor=actor))


def candidates(db, case, m, cfg, target=None):
    start, _ = match.occurrence(case, m)
    rows = db.query(Complaint, Member).options(noload(Complaint.evidence)).outerjoin(
        Member, Complaint.complaint_id == Member.complaint_id).filter(
        *same_scope(case), Complaint.status.notin_(TERMINAL),
        Complaint.complaint_id != case.complaint_id,
        Complaint.created_at >= start - timedelta(minutes=cfg.incident_window_minutes))
    if target:
        rows = rows.filter(Member.incident_id == target)
    groups = defaultdict(list)
    for other, old in rows.order_by(Complaint.created_at, Complaint.complaint_id):
        if not eligible(db, other):
            continue
        if old is None:
            # Existing complaints retain their original columns and timestamps.
            if not match.compare(case, other, m, Member(), cfg):
                continue
            db.execute(insert(Member).values(complaint_id=other.complaint_id,
                                              state="separate").on_conflict_do_nothing())
            old = db.get(Member, other.complaint_id)
        if old.state in ("pending", "review", "excluded", "separated", "dismissed"):
            continue
        groups[old.incident_id].append((other,old))
    found = []
    for key, group in groups.items():
        # Complete linkage prevents a chain of nearby but incompatible reports.
        scores = [match.compare(case, other, m, old, cfg) for other,old in group]
        if not all(scores):
            continue
        evidence = min(scores, key=lambda item:item["score"]).copy()
        evidence["strong"] = all(item["strong"] for item in scores)
        found.append((key, evidence))
    return sorted(found, key=lambda item:item[1]["score"], reverse=True)


def process(cid):
    try:
        sessions = get_session_factory()
        cfg = get_settings()
        with sessions() as db:
            case = db.get(Complaint, cid)
            member = db.get(Member, cid)
            if not case or not member or member.state != "pending":
                return
            words = match.projection(case) if cfg.incident_embedding_url and eligible(db, case) else ""
        vector = None
        if words:
            try:
                vector = match.embed(words, cfg.incident_embedding_url)
            except Exception:
                log.warning("Incident embedding unavailable")
        with sessions.begin() as db:
            case = db.query(Complaint).filter_by(complaint_id=cid).with_for_update().one()
            lock(db, case)
            member = db.query(Member).filter_by(complaint_id=cid).with_for_update().one()
            if member.state != "pending":
                return
            if not eligible(db, case) or case.status in TERMINAL:
                return record(db, member, "excluded", {})
            member.vector = vector
            matches = candidates(db, case, member, cfg)
            if not matches:
                return record(db, member, "separate", {})
            target, evidence = matches[0]
            automatic = evidence["strong"] and len(matches) == 1
            record(db, member, "automatic" if automatic else "review", evidence, target)
    except Exception as error:
        # A committed report remains recoverable via the pending job sweep.
        log.warning("Incident matching deferred: %s", type(error).__name__)


def members(db, case, key):
    return db.query(Complaint, Member).options(noload(Complaint.evidence)).join(
        Member, Member.complaint_id == Complaint.complaint_id).filter(
            *same_scope(case), Member.incident_id == key).order_by(Complaint.created_at).all()


def details(db, actor, cid):
    case = locked_case(db, cid, actor)
    m = db.get(Member, cid)
    if not m or not eligible(db, case) or m.state == "excluded":
        return {"state": "unavailable"}
    rows = members(db, case, m.incident_id)
    ids = [c.complaint_id for c, _ in rows]
    times = [match.occurrence(c, item)[0] for c,item in rows
             if match.occurrence(c, item)[1] != "submission"]
    candidate = members(db, case, m.candidate) if m.candidate else []
    history = db.query(Decision).filter(Decision.complaint_id == cid).order_by(Decision.id.desc())
    # Members see the same non-personal common summary and coarse area.
    anchor = rows[0][0] if rows else case
    links = [dict(id=c.complaint_id, evidence=item.evidence) for c,item in rows if item.evidence]
    return dict(incident=m.incident_id, state=m.state, revision=m.revision, ids=ids, links=links,
                description=match.concept(anchor) or match.PROBLEMS.get(anchor.category_id, anchor.subcategory),
                category=case.category_id, department=case.official_department_id,
                area=anchor.location_area or anchor.location_city or (
                    ", ".join(match_area[::-1]) if (match_area := area(anchor)) else None),
                start=min(times) if times else None, active=any(c.status not in TERMINAL for c,_ in rows),
                evidence=m.evidence, candidate=m.candidate,
                candidateIds=[c.complaint_id for c,_ in candidate],
                history=[dict(action=h.action, at=h.created_at, incident=h.incident_id,
                              previous=h.previous_id, candidate=h.candidate, evidence=h.evidence) for h in history])


def decide(db, actor, cid, data):
    case = locked_case(db, cid, actor)
    lock(db, case)
    m = db.query(Member).filter_by(complaint_id=cid).with_for_update().first()
    conflict = HTTPException(409, "Incident changed. Refresh and review again.")
    if (not m or m.revision != data.revision or m.incident_id != data.incident
            or not eligible(db, case) or m.candidate != data.candidate):
        raise conflict
    if data.action == "separate":
        if len(members(db, case, m.incident_id)) < 2:
            raise conflict
        record(db, m, "separated", {}, actor=actor.user_id)
    elif m.state != "review" or not m.candidate:
        raise conflict
    elif data.action == "dismiss":
        record(db, m, "dismissed", m.evidence, m.candidate, actor.user_id)
    else:
        found = candidates(db, case, m, get_settings(), m.candidate)
        if not found or case.status in TERMINAL or found[0][1] != m.evidence:
            raise conflict
        record(db, m, "linked", m.evidence, m.candidate, actor.user_id)
    db.commit()
    return {"success": True}
