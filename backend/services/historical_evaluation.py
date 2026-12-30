"""Optional historical candidate evaluation, independent of the local ranking."""
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import text

from config.settings import get_settings
from models.auth import AuthSession
from models.complaint import Complaint
from models.staff import Staff
from models.user import User
from services import demo_history, historical_dev, grievance_guard
from services.historical_client import HistoricalError, post
from services.historical_release import allowed, digest, snapshot
from services.rag_retrieval import query_for

MIN_SIMILARITY = 0.75
DISPLAY_LIMIT = 4


def context(db, session_id, uid, cid):
    session = db.get(AuthSession, session_id)
    actor = db.get(User, uid)
    staff = db.get(Staff, uid)
    if (not session or session.user_id != uid or session.revoked_at
            or session.expires_at <= datetime.now(timezone.utc)
            or not actor or not actor.is_active or actor.role != "officer"
            or not staff or staff.activation_hash or not staff.mfa_secret):
        raise HTTPException(403, "Active officer session required")
    rows, officer = demo_history.visible(db, actor)
    case = db.get(Complaint, cid)
    if (not case or case.escalation_level != officer.escalation_level or case.assigned_officer_id != officer.officer_id
            or case.official_department_id != officer.department_id or case.department_id != actor.department_id):
        raise HTTPException(403, "Assigned officer required")
    query = query_for(db, case)
    if not query:
        return None
    cfg = get_settings()
    if getattr(cfg, "historical_dev_mode", False):
        release = historical_dev.active(cfg)
    else:
        release = db.execute(text("""SELECT release,pin,manifest FROM historical_releases
            WHERE phase='active' AND expires_at>now()""")).mappings().first()
    if not release:
        return None
    label = query.category_id + ":" + query.responsible_department_id
    if (digest(release.manifest) != release.pin or release.manifest["queries"].get(label)
            != digest(query.sanitized_problem)):
        return None
    identity = (release.release, (release.pin, getattr(release, "generation", None)), query, case.assigned_at, case.updated_at)
    return identity, rows, release


def evaluate(db, session_id, uid, cid, transport=None):
    empty = {"method": "historical", "status": "excluded", "items": []}
    try:
        return _evaluate(db, session_id, uid, cid, transport, empty)
    except (HistoricalError, OSError, KeyError, ValueError, TypeError, RecursionError):
        return {**empty, "status": "unavailable"}


def _evaluate(db, session_id, uid, cid, transport, empty):
    first = context(db, session_id, uid, cid)
    if not first:
        return empty
    identity = first[0]
    release, _, query, _, _ = identity
    # Release the connection and force a fresh snapshot after the network wait.
    db.rollback()
    db.expire_all()
    hits = post(get_settings(), "retrieve", release, dict(
        category_id=query.category_id, department_id=query.responsible_department_id,
        sanitized_problem=query.sanitized_problem, limit=5), transport)
    # The wire contract returns up to five ranked candidates. Cap only after authorization.
    hits = [hit for hit in hits if hit['score'] >= MIN_SIMILARITY]
    versions = None
    if hasattr(first[2], "checks"):
        versions = historical_dev.confirm(get_settings(), first[2], hits, transport)
    second = context(db, session_id, uid, cid)
    if not second or second[0] != identity:
        return empty
    _, rows, active = second
    items = []
    if hits:
        safe = snapshot(db)
        candidates = rows.filter(demo_history.History.category_id == query.category_id,
                                 demo_history.History.department_id == query.responsible_department_id,
                                 demo_history.History.grievance_id.in_([x["grievance_id"] for x in hits]))
        local = {row[0].grievance_id: row for row in candidates}
        if versions is None:
            versions = dict(db.execute(text("""SELECT DISTINCT ON (grievance_id) grievance_id,
            CASE WHEN state='indexed' AND operation='upsert' THEN document_version END AS version
            FROM historical_events WHERE release=:r AND grievance_id=ANY(:ids)
            ORDER BY grievance_id, document_version DESC"""),
                dict(r=release, ids=[x["grievance_id"] for x in hits])).all())
        for hit in hits:
            gid = hit["grievance_id"]
            if (gid in local and versions.get(gid) == hit["document_version"]
                    and grievance_guard.check_history(local[gid][0])
                    and allowed(active.manifest, gid, safe)):
                items.append(demo_history.present(local[gid], hit["score"]))
                if len(items) == DISPLAY_LIMIT:
                    break
    return {"method": "historical", "status": "ready", "items": items}
