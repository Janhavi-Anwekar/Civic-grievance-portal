"""Run immediately after demo_history_checks in the same disposable test database."""
from datetime import datetime, timedelta, timezone
import json
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

import httpx
from pydantic import SecretStr
from sqlalchemy import text

from api.demo_history import ReleaseAction
from db.session import get_engine, get_session_factory
from models.auth import AuthSession
from models.category import Category
from models.staff import Officer, Staff
from models.user import User
from scripts.historical_worker import cycle
from services.historical_client import ORIGIN, HistoricalError, candidates
from services.historical_evaluation import evaluate
from services.historical_release import control, digest, manifest, release_status

url = get_engine().url
if (__name__ != "__main__" or url.host != "127.0.0.1" or url.port != 56147
        or url.database != "staffdemo"):
    raise RuntimeError("Requires the isolated demo test fixture")
Session = get_session_factory()
expiry = datetime.now(timezone.utc) + timedelta(hours=1)
sid = uuid4()
with Session.begin() as db:
    db.get(Category, "C003").identity_hiding = False
    uid = db.query(Officer).one().user_id
    account = db.get(Staff, uid)
    account.activation_hash, account.mfa_secret = None, "fixture"
    db.add(AuthSession(session_id=sid, user_id=uid, expires_at=expiry, token_hash="test", csrf_token="test"))
limits = dict(attempts=3, seconds=300, resets=1)
with Session() as db:
    m = manifest(db, "test", limits)
    assert len(m["members"]) == 672


def approve(action):
    with Session() as db:
        return control(db, db.query(User).filter_by(role="admin").one(), ReleaseAction(
            action=action, release="test", pin=digest(m), ticket="TEST", limits=limits,
            ai_confirmed=True, expires_at=expiry))


approve("stage")
cfg = SimpleNamespace(ai_base_url=ORIGIN, historical_sync_key=SecretStr("fixture-write"),
                      historical_retrieval_key=SecretStr("fixture-read"),
                      rag_sync_key=None, rag_retrieval_key=None, ai_api_key=None)
sent, requests = {}, set()
lost = True


def mock(request):
    global lost
    body = json.loads(request.content)
    envelope = {k: body.pop(k) for k in ("source","dataset_version","request_id")}
    assert envelope["request_id"] not in requests
    requests.add(envelope["request_id"])
    assert "Private Test Road" not in request.content.decode()
    if request.url.path == "/api/historical/retrieve":
        assert "X-Historical-Retrieval-Key" in request.headers and "X-Historical-Sync-Key" not in request.headers
        assert set(body) == {"category_id","department_id","sanitized_problem","limit"}
        gid = next(g for g, e in sent.items() if e.get("category_id") == "C003")
        return httpx.Response(200, json=dict(**envelope, matches=[
            dict(grievance_id=gid, score=0.91, document_version=1),
            dict(grievance_id="GRV-99999", score=0.71, document_version=1)]))
    assert "X-Historical-Sync-Key" in request.headers and "X-Historical-Retrieval-Key" not in request.headers
    results = []
    if "records" in body:
        assert len(body["records"]) <= 25
        for item in body["records"]:
            gid = item["grievance_id"]
            if item["operation"] == "upsert":
                assert gid not in sent
                assert digest([item["category_id"],item["department_id"],item["problem"]]) == m["members"][gid]
            else:
                assert len(item) == 4 and item["document_version"] == 2
            sent[gid] = item
            results.append(dict(status="accepted", **{k:item[k] for k in ("event_id","grievance_id","document_version")}))
        if lost:
            lost = False
            raise httpx.ReadTimeout("simulated lost response")
    else:
        for check in body["checks"]:
            assert check["event_id"] == sent[check["grievance_id"]]["event_id"]
            results.append(dict(**check, state="indexed" if check["operation"]=="upsert" else "deleted"))
    return httpx.Response(200, json=dict(**envelope, results=results))


transport = httpx.MockTransport(mock)


def drain():
    for _ in range(65):
        with Session.begin() as db:
            db.execute(text("UPDATE historical_events SET due_at=now() WHERE state='checking'"))
        if not cycle(Session, cfg, transport):
            with Session() as db:
                if not any(e["state"] in ("pending","checking") for e in release_status(db,"test")["events"]):
                    return
    raise AssertionError("incomplete mock release")


drain()
assert len(sent) == 672
assert approve("activate")["phase"] == "paused"
assert approve("resume")["phase"] == "active"
with Session() as db, patch("services.historical_evaluation.get_settings", return_value=cfg):
    result = evaluate(db, sid, uid, "DEMO-TEST", transport)
    assert len(result["items"]) == 1 and result["items"][0]["score"] == 0.91
    assert result["items"][0]["category_id"] == "C003"
try:
    candidates([dict(grievance_id="GRV-00001", score=0.59, document_version=1)])
except HistoricalError:
    pass
else:
    raise AssertionError("low score accepted")
# Exercise adoption independently of the staged fixture's event versions.
from pathlib import Path
from tempfile import TemporaryDirectory
from services import historical_dev as dev
from api.demo_history import HistoricalEvaluation
from fastapi import HTTPException

cfg.environment = "development"
cfg.historical_dev_mode = True
checks = [dict(event_id=str(uuid4()), operation="upsert", grievance_id=g, document_version=3)
          for g in sent]
export = dict(collection=dev.COLLECTION, dataset_version=dev.RELEASE, manifest_sha256=dev.PIN, checks=checks)
allowed = sorted(g for g, e in sent.items() if e["category_id"] == "C003")
wrong = next(g for g, e in sent.items() if e["department_id"] != "D002")
other = next(g for g, e in sent.items() if e["department_id"] == "D002" and e["category_id"] != "C003")
mode = "normal"
batches = []


def development(request):
    body = json.loads(request.content)
    assert body["dataset_version"] == dev.RELEASE and "Private Test Road" not in request.content.decode()
    meta = {k:body.pop(k) for k in ("source","dataset_version","request_id")}
    if request.url.path.endswith("/reconcile"):
        assert "X-Historical-Sync-Key" in request.headers
        batches.append(len(body["checks"]))
        state = "superseded" if mode == "withdrawn" else "indexed"
        return httpx.Response(200, json=dict(**meta, results=[dict(**x, state=state) for x in body["checks"]]))
    assert request.url.path.endswith("/retrieve") and "X-Historical-Retrieval-Key" in request.headers
    assert body["category_id"] == "C003" and body["department_id"] == "D002" and body["limit"] == 5
    if mode == "timeout":
        raise httpx.ReadTimeout("test")
    if mode == "offline":
        raise httpx.ConnectError("test")
    if mode == "auth":
        return httpx.Response(401)
    ids = {"empty": [], "duplicate": [allowed[0]] * 2, "filter": [wrong, other, "GRV-99999"]}.get(mode, allowed[:5])
    scores = {"mixed": [0.91, 0.75, 0.7499, 0.69, 0.60], "weak": [0.74, 0.72, 0.7, 0.65, 0.6]}
    hits = [dict(grievance_id=g, score=scores.get(mode, [0.95, 0.9, 0.85, 0.8, 0.79])[i], document_version=2 if mode == "old" else 3)
            for i,g in enumerate(ids)]
    return httpx.Response(200, json=dict(**meta, matches=hits))


with TemporaryDirectory() as tmp, patch.object(dev, "receipt_path", return_value=Path(tmp)/"receipt.json"), \
        patch("services.historical_evaluation.get_settings", return_value=cfg):
    path = Path(tmp)/"export.json"
    path.write_text(json.dumps(export))
    wire = httpx.MockTransport(development)
    def transient(request):
        return httpx.Response(503)
    with patch("services.historical_dev.sleep") as delay:
        try:
            dev.reconcile(Session, cfg, path, httpx.MockTransport(transient))
        except HistoricalError as error:
            assert error.reason == "http_503" and delay.call_count == 4
        else:
            raise AssertionError("retry budget ignored")
    assert dev.reconcile(Session, cfg, path, wire) == {"indexed": 672}
    assert batches == [25]*26+[22]
    for mode in ("normal","mixed","weak","empty","duplicate","timeout","offline","auth","withdrawn","old","filter"):
        with Session() as db:
            result = HistoricalEvaluation.model_validate(evaluate(db, sid, uid, "DEMO-TEST", wire))
            assert result.status == ("unavailable" if mode in ("timeout","offline","auth","duplicate") else "ready")
            assert len(result.items) == {"normal": 4, "mixed": 2}.get(mode, 0)
            if mode == "mixed":
                assert [i.score for i in result.items] == [0.91, 0.75]
    with Session() as db:
        try:
            evaluate(db, uuid4(), uid, "DEMO-TEST", wire)
        except HTTPException as exc:
            assert exc.status_code == 403
        else:
            raise AssertionError("unknown session")
    # Use real session lookup, complaint submission, claim and dashboard routes.
    from fastapi.testclient import TestClient
    from main import app
    from models.complaint import Complaint
    from services.security import hash_session_token
    from services.historical_client import post
    with Session.begin() as db:
        citizen = db.query(User).filter_by(role="citizen").one()
        citizen.is_mobile_verified = True
        db.add(AuthSession(session_id=uuid4(), user_id=citizen.user_id, expires_at=expiry,
                           token_hash=hash_session_token("fixture-user"), csrf_token="test"))
        db.get(AuthSession, sid).token_hash = hash_session_token("fixture-officer")
    client = TestClient(app)
    client.cookies.set("jansetu_session", "fixture-user")
    client.headers["X-CSRF-Token"] = "test"
    with patch("services.rag_retrieval.warm"):
        submission = client.post("/api/complaints/submit", json=dict(
            description="Water pipeline leaking at Private Test Road", location=dict(address="Private Test Road"),
            durationOfProblem="3 days", inputLanguage="en", categoryId="C003", category="Water Supply",
            subcategory="Pipeline leakage", preferredDepartmentId="water-supply", idempotencyKey=uuid4().hex))
    assert submission.status_code == 201, submission.status_code
    cid = submission.json()["complaintId"]
    assert submission.json()["categoryId"] == "C003"
    base = "/api/staff/demo-history/cases/" + cid
    route = base + "/historical-evaluation"
    assert client.get(route).status_code == 403
    client.cookies.set("jansetu_session", "fixture-officer")
    assert client.get(route).status_code == 403
    assert client.post("/api/staff/cases/" + cid + "/claim").status_code == 200
    assert client.get(base + "/recommendations").json()["status"] == "ready"
    mode = "normal"
    with patch("services.historical_evaluation.post", side_effect=lambda *a: post(*a[:4], wire)), \
            patch("services.historical_dev.post", side_effect=lambda *a: post(*a[:4], wire)):
        response = client.get(route)
    assert response.status_code == 200 and len(response.json()["items"]) == 4
    assert "Private Test Road" not in response.text
    with Session() as db:
        assert db.get(Complaint, cid).status == "assigned"
    print("PASS citizen submit, classification, officer claim, dashboard API and open status")
    path.write_text(json.dumps(dict(export, checks=[checks[0]]*672)))
    try:
        dev.reconcile(Session, cfg, path, wire)
    except HistoricalError:
        pass
    else:
        raise AssertionError("duplicate export accepted")
cfg.historical_dev_mode = False
print("PASS dev reconciliation, four matches, threshold, empty, duplicate, timeout, offline, auth, withdrawal, versions and filters")

with Session.begin() as db:
    db.get(Category, "C003").sensitive = True
drain()
assert sum(e["operation"]=="delete" for e in sent.values()) == 30
print("PASS isolated 672-member sync, lost receipt, reconciliation, activation, authorized join, filtering and 30 withdrawals")
