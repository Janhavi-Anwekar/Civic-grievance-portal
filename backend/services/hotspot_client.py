"""Optional advisory client for the proposed hotspot v1.0 contract."""
from datetime import datetime, timezone
from typing import Literal
from secrets import choice
from string import ascii_uppercase

import httpx
from fastapi import HTTPException
from pydantic import AwareDatetime, BaseModel, Field, StrictBool, StrictInt

from config.settings import get_settings
from models.auth import AuthSession
from models.staff import Staff
from models.user import User
from services import grievance_guard, hotspots
from services.historical_client import ORIGIN


class Group(BaseModel):
    incident_id: str
    complaint_ids: list[str]
    first_reported_at: AwareDatetime
    last_reported_at: AwareDatetime
    resolved_at: AwareDatetime | None


class Support(BaseModel):
    complaint_id: str
    source: Literal["genuine_complaint"]
    similarity_score: float = Field(strict=True, ge=0, le=1, allow_inf_nan=False)
    relationship: Literal["duplicate_report", "previous_incident", "related_infrastructure_issue"]
    submitted_at: AwareDatetime
    resolved_at: AwareDatetime | None
    locality: str
    department_id: str


class Cause(BaseModel):
    cause: str
    supporting_complaint_ids: list[str] = Field(min_length=1)


class Analysis(BaseModel):
    classification: str
    recurrence_detected: StrictBool
    hotspot_detected: StrictBool
    demo_only: StrictBool
    report_count: StrictInt
    distinct_incident_count: StrictInt
    duplicate_report_count: StrictInt
    confidence: Literal["low", "medium", "high"]
    location: dict[str, str]
    incident_groups: list[Group]
    supporting_cases: list[Support]
    pattern_summary: str
    possible_root_causes: list[Cause] = Field(max_length=6)
    uncertainty: str
    preventive_recommendations: list[str] = Field(max_length=8)
    suggested_department_ids: list[str]
    officer_review_required: StrictBool
    automatic_action_allowed: StrictBool
    explanation_status: Literal["generated", "fallback", "unavailable"]


def payload(rows, related, language):
    location = dict(locality="Site A", city="Withheld", location_group_id="LOC-001")
    current = {k: v for k, v in rows[-1].items()
               if k not in ("status", "resolution", "resolved_at", "resolution_verified")}
    token = "".join(choice(ascii_uppercase) for _ in range(16))
    request = dict(schema_version="1.0", request_id="HOTSPOT-" + token, language=language,
                current_complaint={**current, **location},
                candidate_cases=[{**r, **location} for r in rows[:-1]+related if not r.get("nearby")],
                options=dict(lookback_days=365, duplicate_window_hours=72, minimum_recurring_incidents=2,
                             maximum_candidates=30, include_related_categories=any(not r.get("nearby") for r in related)))
    # Only request-local references leave JanSetu. Never persist or reuse this map.
    aliases = {}
    for i, row in enumerate([request["current_complaint"], *request["candidate_cases"]]):
        alias = f"CASE-REF-{i:03d}"
        aliases[alias] = row["complaint_id"]
        row["complaint_id"] = alias
    return request, aliases


def validate(data, request, local, aliases):
    if (not isinstance(data, dict) or data.get("ok") is not True or data.get("schema_version") != "1.0"
            or data.get("request_id") != request["request_id"]):
        raise ValueError()
    a = Analysis.model_validate(data["analysis"])
    current = request["current_complaint"]
    refs = {c["complaint_id"]: c for c in request["candidate_cases"]}
    all_ids = set(refs) | {current["complaint_id"]}
    recurring = local["classification"] in ("recurring_problem", "possible_hotspot")
    if (a.demo_only or not a.officer_review_required or a.automatic_action_allowed
            or a.classification != local["classification"] or a.recurrence_detected != recurring
            or a.hotspot_detected != (a.classification == "possible_hotspot")
            or a.report_count != local["report_count"] or a.distinct_incident_count != len(local["groups"])
            or a.duplicate_report_count != a.report_count - a.distinct_incident_count
            or len(a.incident_groups) != len(local["groups"])
            or any(a.location.get(k) != current[k] for k in ("city", "locality", "location_group_id"))
            or any(not set(c.supporting_complaint_ids) <= all_ids for c in a.possible_root_causes)):
        raise ValueError()
    def timestamp(value):
        return datetime.fromisoformat(value) if value else None
    for group, evidence in zip(sorted(a.incident_groups, key=lambda g: g.first_reported_at), local["groups"]):
        if (not set(group.complaint_ids) <= all_ids
                or sorted(aliases[k] for k in group.complaint_ids) != sorted(r["complaint_id"] for r in evidence)
                or group.first_reported_at != timestamp(evidence[0]["submitted_at"])
                or group.last_reported_at != timestamp(evidence[-1]["submitted_at"])
                or group.resolved_at != max((timestamp(r["resolved_at"]) for r in evidence if r["resolved_at"]), default=None)):
            raise ValueError()
    seen = set()
    for ref in a.supporting_cases:
        if ref.complaint_id not in refs:
            raise ValueError()
        row = refs[ref.complaint_id]
        if (ref.complaint_id in seen or ref.department_id != row["department_id"] or ref.locality != row["locality"]
                or ref.submitted_at != timestamp(row["submitted_at"]) or ref.resolved_at != timestamp(row["resolved_at"])):
            raise ValueError()
        seen.add(ref.complaint_id)
    if not refs.keys() <= seen or (a.explanation_status == "unavailable" and a.classification != "duplicate_reports"):
        raise ValueError()
    if a.explanation_status == "unavailable" and (a.possible_root_causes or a.preventive_recommendations):
        raise ValueError()
    texts = [a.pattern_summary, a.uncertainty, *a.preventive_recommendations, *(c.cause for c in a.possible_root_causes)]
    if (any(not s.strip() or len(s) > 700 or grievance_guard.redact(s, None) != s for s in texts)
            or not grievance_guard.safe_reference("hotspot", *texts)):
        raise ValueError()
    def restore(text):
        for alias, cid in aliases.items():
            text = text.replace(alias, cid)
        return text

    return dict(summary=restore(a.pattern_summary), uncertainty=restore(a.uncertainty),
                causes=[dict(cause=restore(c.cause), supporting_complaint_ids=[aliases[k] for k in c.supporting_complaint_ids])
                        for c in a.possible_root_causes] if recurring else [],
                recommendations=[restore(s) for s in a.preventive_recommendations] if recurring else [],
                status=a.explanation_status)


def explain(db, actor, session_id, cid, language):
    local, rows, related = hotspots.current(db, actor, cid)
    cfg = get_settings()
    key = cfg.hotspot_key.get_secret_value().strip() if cfg.hotspot_key else ""
    other = (cfg.ai_api_key, cfg.rag_sync_key, cfg.rag_retrieval_key,
             cfg.historical_sync_key, cfg.historical_retrieval_key)
    if (not key or any(k and k.get_secret_value() == key for k in other)
            or (cfg.ai_base_url or "").rstrip("/") != ORIGIN or len(rows) < 2
            or local["classification"] == "insufficient_evidence"):
        return dict(local, unavailable=True)
    request, aliases = payload(rows, related, language)
    uid = actor.user_id
    db.rollback()
    db.expire_all()
    explanation = None
    try:
        with httpx.Client(trust_env=False, timeout=httpx.Timeout(60, connect=4)) as client:
            response = client.post(ORIGIN+"/api/hotspots/analyze", json=request,
                                   headers={"X-Hotspot-Analysis-Key": key})
            if response.status_code == 200 and len(response.content) <= 65536:
                explanation = validate(response.json(), request, local, aliases)
    except (httpx.HTTPError, ValueError, KeyError, TypeError, RecursionError):
        pass
    session = db.get(AuthSession, session_id)
    actor = db.get(User, uid)
    staff = db.get(Staff, uid)
    if (not session or session.revoked_at or session.user_id != uid or session.expires_at <= datetime.now(timezone.utc)
            or not actor or not actor.is_active or not staff or staff.activation_hash or not staff.mfa_secret):
        raise HTTPException(403, "Session unavailable")
    fresh, _, _ = hotspots.current(db, actor, cid)
    if fresh["fingerprint"] != local["fingerprint"]:
        raise HTTPException(409, "Evidence changed")
    return dict(fresh, explanation=explanation, unavailable=not explanation)
