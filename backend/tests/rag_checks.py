"""Integration checks. Run once against a fresh migrated disposable staffrag* DB."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
from types import SimpleNamespace

import httpx
from sqlalchemy import text

from db.session import get_engine, get_session_factory
from models.category import Category
from models.complaint import Complaint
from models.complaint_resolution import ComplaintResolution
from models.staff import Staff
from models.user import User
from repositories.complaint_repository import create_complaint_for_user
from schemas.complaint import ComplaintSubmissionRequest
from scripts.rag_worker import claim, deliver, status, make_client
from config.settings import Settings
from services import resolutions
from services.rag_queue import reconcile

factory = get_session_factory()


def sql(statement):
    with factory.begin() as db:
        db.execute(text(statement))


def check():
    url = get_engine().url
    if (url.host != "127.0.0.1" or url.port != 56147 or not url.database.startswith("staffrag")):
        raise RuntimeError("Requires an isolated staffrag test DB on loopback port 56147")
    cid = "RAG-SYNTHETIC"
    with factory.begin() as db:
        assert not db.query(Complaint).count(), "Use a fresh database"
        people = [User(full_name=f"Synthetic {i}", mobile_number=f"970000008{i}") for i in range(3)]
        db.add_all(people)
        db.flush()
        for i in range(2):
            db.add(Staff(user_id=people[i].user_id, employee_id=f"ADM-00000{i+1}"))
        db.flush()
        cat = db.get(Category, "C006")
        cat.auto_resolution_allowed = False
        payload = ComplaintSubmissionRequest(description="PRIVATE description never transmitted",
            location={"address":"PRIVATE address"}, durationOfProblem="3 days",
            inputLanguage="mr", preferredDepartmentId="sanitation")
        case = create_complaint_for_user(db, people[2].user_id, payload, cid)
        case.category_id, case.category, case.subcategory = cat.category_id, cat.category, cat.subcategory
        case.status, case.resolved_at = "resolved", datetime.now(timezone.utc)
        case.officer_notes = "PRIVATE notes"
        db.flush()
        row = ComplaintResolution(complaint_id=cid, resolution_version=1, category_id="C006",
            department_id="D003", resolved_by=people[0].user_id, resolved_at=case.resolved_at,
            resolution_description="PRIVATE resolution")
        db.add(row)
        db.flush()
        rid = row.resolution_id
        actor = SimpleNamespace(role="admin", user_id=people[1].user_id)
    reconcile(factory)
    assert status(factory)["pending"] == 0

    def review(data, privacy=False):
        with factory() as db:
            resolutions.review(db, db.get(Complaint, cid), actor, rid, data, privacy=privacy)

    review(SimpleNamespace(decision="verified"))
    reconcile(factory)
    assert status(factory)["pending"] == 0
    approval = SimpleNamespace(confirmed=True, action="collect", problem=resolutions.PROBLEMS["C006"],
                               summary=resolutions.ACTIONS["collect"])
    review(approval, True)
    assert status(factory)["pending"] == 1
    assert reconcile(factory) == 0
    print("PASS unverified, unapproved, atomic approval, independent policy flag and deduplication")

    history = []
    outcomes = iter(["offline", "timeout", "duplicate", "accepted", "accepted", "stale", "rejected"])
    def respond(request):
        assert request.url.path == "/api/rag/sync"
        assert request.headers["X-RAG-Sync-Key"] == "synthetic"
        body = json.loads(request.content)
        assert list(body) == ["events"] and len(body["events"]) == 1
        event = body["events"][0]
        assert "PRIVATE" not in str(event)
        common = {"operation", "event_id", "document_id", "document_version"}
        if event["operation"] == "upsert":
            assert set(event) == common | {"category_id","category","subcategory","responsible_department_id",
                "sanitized_problem","sanitized_resolution","language","resolved_at","verified_at"}
            assert event["sanitized_resolution"] == approval.summary
        else:
            assert set(event) == common
        history.append(event)
        outcome = next(outcomes)
        if outcome == "offline":
            raise httpx.ConnectError("offline")
        if outcome == "timeout":
            raise httpx.ReadTimeout("lost reply")
        return httpx.Response(200, json={"results":[{"event_id":event["event_id"], "status":outcome}]})

    settings = Settings(_env_file=None, ai_base_url="http://ai.test", ai_api_key="other",
                        GRIEVANCE_AI_RAG_SYNC_KEY="synthetic")
    client = make_client(settings, httpx.MockTransport(respond))
    def run():
        reconcile(factory)
        return deliver(factory, client, claim(factory))

    with ThreadPoolExecutor(2) as pool:
        claims = list(pool.map(claim, [factory, factory]))
    assert sorted(map(len, claims)) == [0, 1]
    expired = claims[0] or claims[1]
    get_engine().dispose()
    due = "UPDATE rag_outbox SET due_at=now() WHERE state IN ('processing','retry')"
    sql(due)
    fresh = claim(factory)
    assert not deliver(factory, client, expired)
    deliver(factory, client, fresh)
    assert status(factory)["retry"] == 1
    sql(due)
    run()
    assert status(factory)["retry"] == 1
    sql(due)
    run()
    assert history[0] == history[1] == history[2] and status(factory)["delivered"] == 1
    print("PASS concurrent claim, restart recovery, offline, timeout, stable retry, duplicate and privacy")
    sql("UPDATE categories SET sensitive=true WHERE category_id='C006'")
    run()
    assert history[-1]["operation"] == "delete" and history[-1]["document_version"] == 2
    sql("UPDATE categories SET sensitive=false WHERE category_id='C006'")
    run()
    assert history[-1]["operation"] == "upsert" and history[-1]["document_version"] == 3
    sql("UPDATE complaint_resolutions SET privacy_approved_at=NULL")
    run()
    assert status(factory)["stale"] == 1 and status(factory)["delivered"] == 3
    review(approval, True)
    sql("UPDATE complaint_resolutions SET verification_status='invalidated', invalidated_at=now()")
    run()
    assert history[-1]["operation"] == "delete" and history[-1]["document_version"] == 6
    assert status(factory)["failed"] == 1 and not claim(factory)
    print("PASS sensitivity, restoration, stale, privacy and verification revocation, obsolete upsert and rejection")
    sql("UPDATE complaint_resolutions SET verification_status='verified',invalidated_at=NULL,privacy_approved_at=NULL")
    review(approval, True)
    with factory() as db:
        db.execute(text("UPDATE complaints SET status='in_progress'"))
        db.rollback()
    assert status(factory)["pending"] == 1
    sql("UPDATE complaints SET status='in_progress'")
    with factory() as db:
        assert db.execute(text("SELECT operation, document_version FROM rag_outbox ORDER BY document_version DESC LIMIT 1")).one() == ("delete",8)
    print("PASS transactional rollback and reopening tombstone")
    client.close()
    # The pending upsert is now obsolete. No HTTP error may discard the delete.
    with make_client(settings, httpx.MockTransport(lambda req: httpx.Response(401))) as client:
        run()
        assert status(factory)["failed"] == 2 and not claim(factory)
    sql("UPDATE complaints SET status='resolved'")
    reconcile(factory)
    sql("UPDATE complaint_resolutions SET sanitized_resolution='Completed the pending service request.'")
    reconcile(factory)
    with factory() as db:
        assert db.execute(text("SELECT privacy_approved_at FROM complaint_resolutions")).scalar() is None
        assert db.execute(text("SELECT operation FROM rag_outbox ORDER BY document_version DESC LIMIT 1")).scalar() == "delete"
    print("PASS authentication failure parked and material edit requires new privacy approval")

    sql("""WITH docs AS (
        INSERT INTO rag_documents(complaint_id,version,dirty)
        SELECT 'synthetic-' || n,1,false FROM generate_series(1,101) n RETURNING document_id
    ) INSERT INTO rag_outbox(document_id,document_version,operation)
        SELECT document_id,1,'delete' FROM docs""")
    def mixed(request):
        events = json.loads(request.content)["events"]
        assert len(events) <= 100
        return httpx.Response(200,json={"results":list(reversed([
            dict(event_id=e["event_id"], status="duplicate" if i else "stale")
            for i,e in enumerate(events)]))})
    with make_client(settings, httpx.MockTransport(mixed)) as client:
        assert run() <= 100
        assert 0 < run() <= 100 and not claim(factory)
        assert status(factory)["delivered"] == 103 and status(factory)["stale"] == 3
    print("PASS batch cap and per-event results")


if __name__ == "__main__":
    check()

