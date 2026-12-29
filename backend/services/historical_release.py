"""Immutable approved projection and admin release control for historical cases only."""
import hashlib
import json
import re
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import text

from models.category import Category
from models.demo_history import DemoHistory
from models.department import Department
from services.demo_import import RELEASE, SOURCE as FILE, parse, validate
from services.historical_client import SOURCE, canonical
from services.resolutions import PROBLEMS

# AI catalog digest from the signed-off handoff. Operator must compare the AI runtime pin.
MASTER = "1d80dc4372352584c1af105edfabfc373d2277e8b38abf42e8211f18f7cc878b"
LATEST = """SELECT DISTINCT ON (grievance_id) * FROM historical_events
            WHERE release=:r ORDER BY grievance_id,document_version DESC"""


def digest(value):
    return hashlib.sha256(canonical(value)).hexdigest()


def snapshot(db):
    raw = FILE.read_bytes()
    if hashlib.sha256(raw).hexdigest() != RELEASE:
        raise ValueError("Unreviewed source")
    masters = {c.category_id: (c, d) for c, d in db.query(Category, Department).join(
        Department, Department.department_id == Category.responsible_department_id)}
    approved = {}
    seen = set()
    for row in parse(raw):
        if row["grievance_id"] in seen:
            raise ValueError("Duplicate historical identity")
        seen.add(row["grievance_id"])
        fields, private, errors = validate(row, masters)
        if fields and not private and not errors:
            approved[fields["grievance_id"]] = fields
    safe = {}
    for h in db.query(DemoHistory):
        fields = approved.get(h.grievance_id)
        if (fields and h.category_id in PROBLEMS and
                all(getattr(h, k) == value for k, value in fields.items())):
            safe[h.grievance_id] = dict(category_id=h.category_id, department_id=h.department_id,
                                        problem=h.sanitized_problem)
    return safe


def member(data):
    return digest([data["category_id"], data["department_id"], data["problem"]])


def manifest(db, release, limits):
    data = snapshot(db)
    if not data or not re.fullmatch("[a-z0-9][a-z0-9._-]{0,63}", release):
        raise ValueError("Invalid or empty release")
    return dict(source=SOURCE, dataset_version=release, file_sha256=RELEASE, master_sha256=MASTER,
                members={gid: member(item) for gid, item in data.items()},
                queries={x["category_id"] + ":" + x["department_id"]: digest(PROBLEMS[x["category_id"]])
                         for x in data.values()}, limits=limits)


def event(db, release, gid, version, projection=None):
    identity = dict(event_id=str(uuid4()), grievance_id=gid, document_version=version,
                    operation="delete" if projection is None else "upsert")
    fingerprint = digest({**identity, **(projection or {})})
    db.execute(text("""INSERT INTO historical_events
        (release, event_id, grievance_id, document_version, operation, fingerprint)
        VALUES (:r, :event_id, :grievance_id, :document_version, :operation, :fp)"""),
        dict(r=release, fp=fingerprint, **identity))


def current(db, release):
    return db.execute(text(LATEST), {"r": release}).mappings().all()


def allowed(m, gid, data):
    record = data.get(gid)
    return bool(record and m["members"].get(gid) == member(record)
                and m["queries"].get(record["category_id"] + ":" + record["department_id"])
                == digest(PROBLEMS.get(record["category_id"])))


def release_status(db, release):
    row = db.execute(text("SELECT * FROM historical_releases WHERE release=:r"), {"r": release}).mappings().first()
    if not row:
        raise HTTPException(404, "Historical release not found")
    counts = db.execute(text("""SELECT state, error, count(*) AS count,
        count(*) FILTER (WHERE started_at < now()-interval '15 minutes'
            AND state NOT IN ('indexed','deleted')) AS escalated
        FROM (""" + LATEST + """) e GROUP BY state,error"""), {"r": release}).mappings().all()
    return dict(release=release, pin=row.pin, phase=row.phase, expires_at=row.expires_at,
                expected=len(row.manifest["members"]), events=[dict(c) for c in counts])


def control(db, actor, req):
    from config.settings import get_settings
    if get_settings().historical_dev_mode:
        raise HTTPException(409, "Release changes disabled during development retrieval")
    if not db.execute(text("SELECT pg_try_advisory_xact_lock(174236091)")).scalar():
        raise HTTPException(409, "Historical worker busy. Try again.")
    r = req.release
    row = db.execute(text("SELECT * FROM historical_releases WHERE release=:r FOR UPDATE"), {"r": r}).mappings().first()
    now = datetime.now(timezone.utc)
    expires = req.expires_at or now
    if req.action in ("stage", "renew") and expires <= now:
        raise HTTPException(422, "A future grant expiry is required")
    if req.action == "stage":
        m = manifest(db, r, req.limits.model_dump())
        if row or digest(m) != req.pin or not req.ai_confirmed:
            raise HTTPException(409, "Confirm a new AI-staged manifest and matching pin")
        db.execute(text("""INSERT INTO historical_releases(release,pin,manifest,phase,expires_at,approved_by)
            VALUES (:r,:pin,CAST(:m AS jsonb),'staged',:expires,:actor)"""),
            dict(r=r, pin=req.pin, m=json.dumps(m), expires=expires, actor=actor.user_id))
        data = snapshot(db)
        for gid in m["members"]:
            if not allowed(m, gid, data):
                raise HTTPException(409, "Snapshot changed during staging")
            event(db, r, gid, 1, data[gid])
    else:
        if not row or row.pin != req.pin or row.phase == "retired":
            raise HTTPException(409, "Unknown pin or retired release")
        phase = row.phase
        if req.action not in ("renew", "revoke"):
            expires = row.expires_at
        if req.action == "revoke":
            expires = now
        elif req.action == "recheck":
            # Never assume a prior failure means the remote event was absent.
            db.execute(text("""UPDATE historical_events SET state='checking', failures=0, due_at=now()
                WHERE release=:r AND state='blocked'"""), {"r": r})
        elif req.action == "drain":
            if not req.ai_confirmed or phase == "active":
                raise HTTPException(409, "Pause first and confirm the AI draining fence")
            phase = "draining"
        elif req.action == "pause" and phase == "active":
            phase = "paused"
        elif req.action == "retire" and phase == "draining":
            if any(e.state != "deleted" for e in current(db, r)):
                raise HTTPException(409, "Deletions are not confirmed")
            phase = "retired"
        elif (req.action, phase) in (("activate", "staged"), ("resume", "paused")):
            if not req.ai_confirmed or expires <= now:
                raise HTTPException(409, "Confirm the AI barrier and a valid grant")
            if db.execute(text("""SELECT 1 FROM historical_releases WHERE release<>:r
                    AND phase IN ('active','paused','draining')"""), {"r": r}).first():
                raise HTTPException(409, "Complete the prior release withdrawal")
            proof = current(db, r)
            if ({e.grievance_id for e in proof if e.operation == "upsert" and e.state == "indexed"}
                    != set(row.manifest["members"]) or digest(manifest(db, r, row.manifest["limits"])) != req.pin):
                raise HTTPException(409, "Incomplete or changed historical snapshot")
            phase = "paused" if req.action == "activate" else "active"
        elif req.action not in ("renew", "revoke"):
            raise HTTPException(409, "Invalid release transition")
        db.execute(text("""UPDATE historical_releases SET phase=:phase,expires_at=:expires,
            approved_by=:actor WHERE release=:r"""), dict(r=r, phase=phase, expires=expires, actor=actor.user_id))
    result = release_status(db, r)
    db.execute(text("""INSERT INTO historical_grants(release, actor, ticket, action, expires_at, evidence)
        VALUES (:r,:a,:ticket,:action,:expires,CAST(:proof AS jsonb))"""),
        dict(r=r, a=actor.user_id, ticket=req.ticket, action=req.action, expires=expires,
             proof=json.dumps(dict(pin=req.pin, ai_confirmed=req.ai_confirmed, phase=result["phase"],
                                   events=result["events"]))))
    db.commit()
    return result
