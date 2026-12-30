"""Read-only historical suggestions. No complaint text crosses the AI boundary."""
import asyncio
import logging
from dataclasses import dataclass
from datetime import datetime
from threading import Lock
from time import monotonic
from uuid import UUID, uuid4

import httpx
from fastapi import HTTPException
from pydantic import AliasChoices, BaseModel, Field
from sqlalchemy import text
from starlette.concurrency import run_in_threadpool

from config.settings import get_settings
from db.session import get_session_factory
from models.category import Category
from models.complaint import Complaint
from models.department import Department
from models.staff import Officer
from services.department_ids import DEPARTMENTS
from services.rag_queue import snapshot
from services.grievance_guard import safe_reference
from services.resolutions import PROBLEMS

log = logging.getLogger(__name__)


@dataclass(frozen=True)
class Query:
    category_id: str
    responsible_department_id: str
    sanitized_problem: str
    auto_resolution_allowed: bool
    is_sensitive: bool
    identity_hiding: bool
    language: str = "en"  # Phase 1 templates are English.


def query_for(db, case):
    if (not case or case.status in ("resolved", "closed", "rejected") or case.transfer_requested
            or case.category_id not in PROBLEMS or not case.official_department_id):
        return None
    cat = db.get(Category, case.category_id)
    dept = db.get(Department, case.official_department_id)
    if (not cat or not dept or not cat.auto_resolution_allowed or cat.sensitive or cat.identity_hiding
            or cat.responsible_department_id != dept.department_id
            or cat.responsible_department != dept.department_name
            or DEPARTMENTS.get(dept.department_id) != (dept.department_name, case.department_id)
            or (cat.category, cat.subcategory) != (case.category, case.subcategory)):
        return None
    return Query(cat.category_id, dept.department_id, PROBLEMS[cat.category_id],
                 cat.auto_resolution_allowed, cat.sensitive, cat.identity_hiding)


class Match(BaseModel):
    document_id: UUID
    document_version: int = Field(strict=True, gt=0)
    category_id: str
    responsible_department_id: str
    sanitized_problem: str
    sanitized_resolution: str
    resolved_at: datetime
    verified_at: datetime
    score: float = Field(strict=True, ge=-1, le=1, allow_inf_nan=False,
                         validation_alias=AliasChoices("similarity_score", "similarity", "score"))


class Reply(BaseModel):
    request_id: UUID
    status: str
    results: list[Match] = Field(max_length=100)


@dataclass(frozen=True)
class Ref:
    document: UUID
    version: int
    score: float


def credentials(cfg):
    secret = cfg.rag_retrieval_key
    key = secret.get_secret_value() if secret else ""
    if (not cfg.ai_base_url or not key or not key.isascii() or not key.isprintable()
            or key.strip() != key or any(other and other.get_secret_value() == key
                                        for other in (cfg.ai_api_key, cfg.rag_sync_key))):
        return None
    return key


async def retrieve(query, cfg, transport=None):
    key = credentials(cfg)
    if not key:
        raise ValueError("Retrieval is not configured")
    request_id = uuid4()
    timeout = httpx.Timeout(cfg.rag_retrieval_timeout_seconds, connect=cfg.rag_connect_timeout_seconds)
    async with httpx.AsyncClient(timeout=timeout, trust_env=False, transport=transport) as client:
        response = await client.post(cfg.ai_base_url.rstrip("/") + "/api/rag/retrieve",
                                     headers={"X-RAG-Retrieval-Key": key},
                                     json={"request_id": str(request_id), **vars(query)})
        response.raise_for_status()
        reply = Reply.model_validate_json(response.content)
    if reply.request_id != request_id or reply.status.lower() not in (
            "ok", "success", "no_match", "no_matches", "no_results", "empty"):
        raise ValueError("Invalid retrieval response")
    if reply.results and reply.status.lower() not in ("ok", "success"):
        raise ValueError("Contradictory retrieval response")
    # Never retain or render remote text. The local version is authoritative.
    unique = {}
    for m in sorted(reply.results, key=lambda item: -item.score):
        if (m.category_id == query.category_id
                and m.responsible_department_id == query.responsible_department_id):
            unique.setdefault((m.document_id, m.document_version),
                              Ref(m.document_id, m.document_version, m.score))
    return tuple(unique.values())


# Identical template queries share a bounded, process-local cache, never access rights.
_cache = {}
_lock = Lock()


def current_query(cid):
    with get_session_factory()() as db:
        return query_for(db, db.get(Complaint, cid))


async def warm(cid):
    try:
        cfg = get_settings()
        if not credentials(cfg):
            return
        query = await run_in_threadpool(current_query, cid)
        if not query:
            return
        with _lock:
            if query in _cache and _cache[query][0] > monotonic():
                return
            _cache[query] = (monotonic() + cfg.rag_retrieval_timeout_seconds + 5, "loading", ())
        try:
            refs = await asyncio.wait_for(retrieve(query, cfg), cfg.rag_retrieval_timeout_seconds)
            entry = (monotonic() + (120 if refs else 30), "ready", refs)
        except Exception as exc:
            code = exc.response.status_code if isinstance(exc, httpx.HTTPStatusError) else None
            log.warning("rag_retrieval_failed type=%s status=%s", type(exc).__name__, code)
            entry = (monotonic() + (300 if code in (401, 403) else 30), "unavailable", ())
        with _lock:
            _cache[query] = entry
    except Exception as exc:
        log.warning("rag_prefetch_failed type=%s", type(exc).__name__)


def approved_matches(db, cid, query, refs):
    if not refs:
        return []
    rows = db.execute(text("""
        SELECT d.document_id, d.version, d.complaint_id, o.fields
        FROM rag_documents d JOIN rag_outbox o ON o.document_id=d.document_id
            AND o.document_version=d.version
        WHERE d.document_id=ANY(:ids) AND d.published AND NOT d.dirty
          AND d.complaint_id<>:cid AND o.operation='upsert' AND o.state='delivered'
    """), dict(ids=list({r.document for r in refs}), cid=cid)).mappings()
    live = {(r.document_id, r.version): r for r in rows}
    items = []
    for ref in refs:
        row = live.get((ref.document, ref.version))
        if not row:
            continue
        source = db.get(Complaint, row.complaint_id)
        fields = snapshot(db, source) if source else None
        if (not fields or fields != row.fields or fields["category_id"] != query.category_id
                or fields["responsible_department_id"] != query.responsible_department_id):
            continue
        if not safe_reference("verified", fields["sanitized_problem"], fields["sanitized_resolution"]):
            continue
        items.append(dict(problem=fields["sanitized_problem"], resolution=fields["sanitized_resolution"],
                          category=fields["category"], subcategory=fields["subcategory"],
                          department=DEPARTMENTS[query.responsible_department_id][0],
                          score=ref.score, verifiedAt=fields["verified_at"], resolvedAt=fields["resolved_at"]))
        if len(items) == 5:
            break
    return items


def recommendations(db, actor, cid, tasks):
    case = db.get(Complaint, cid)
    if not case:
        raise HTTPException(404, "Complaint not found.")
    if actor.role != "admin":
        officer = db.query(Officer).filter_by(user_id=actor.user_id).first()
        if (actor.role != "officer" or not officer or case.escalation_level != officer.escalation_level or case.assigned_officer_id != officer.officer_id
                or officer.department_id != case.official_department_id
                or actor.department_id != case.department_id):
            raise HTTPException(403, "Assigned officer required.")
    query = query_for(db, case)
    if not query:
        return {"status": "excluded", "items": []}
    if not credentials(get_settings()):
        return {"status": "unavailable", "items": []}
    with _lock:
        expires, state, refs = _cache.get(query, (0, "loading", ()))
    if expires <= monotonic():
        tasks.add_task(warm, cid)
        return {"status": "loading", "items": []}
    return {"status": state, "items": approved_matches(db, cid, query, refs)}

