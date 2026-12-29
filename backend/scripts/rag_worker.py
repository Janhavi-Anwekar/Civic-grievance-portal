"""Run with python -m scripts.rag_worker [--status | --once | --retry-failed]."""
import argparse
import json
import logging
import random
import time

import httpx
from sqlalchemy import text

from config.settings import get_settings
from db.session import get_session_factory
from services.rag_queue import reconcile, snapshot
from models.complaint import Complaint

log = logging.getLogger("rag")
ACTIVE = "('pending','retry','processing')"


def claim(factory):
    with factory.begin() as db:
        return db.execute(text(f"""
            WITH ready AS (
                SELECT event_id FROM rag_outbox
                WHERE state IN {ACTIVE} AND due_at <= now()
                ORDER BY due_at, created_at LIMIT 100 FOR UPDATE SKIP LOCKED
            )
            UPDATE rag_outbox o SET state='processing', attempts=attempts+1,
                attempted_at=now(), due_at=now()+interval '2 minutes'
            FROM ready WHERE ready.event_id=o.event_id
            RETURNING o.event_id, o.attempts
        """)).all()


def send(client, events):
    try:
        response = client.post("/api/rag/sync", json={"events": events})
    except httpx.TransportError as exc:
        return {}, type(exc).__name__, False
    code = response.status_code
    if not 200 <= code < 300:
        return {}, f"http_{code}", code < 500 and code not in (408, 425, 429)
    try:
        rows = response.json()["results"]
        results = {r["event_id"]: r["status"] for r in rows}
        if len(results) != len(rows):
            raise ValueError
        return results, "unknown_result", False
    except (KeyError, ValueError, TypeError):
        return {}, "invalid_response", False


def deliver(factory, client, claims):
    if not claims:
        return 0
    # Only lock outbox rows across HTTP. Staff changes can still append tombstones.
    # Attempt number fences expired claims. SKIP LOCKED protects long requests.
    with factory.begin() as db:
        owned = dict(claims)
        rows = db.execute(text("""
            SELECT o.*, d.version, d.dirty, d.complaint_id FROM rag_outbox o
            JOIN rag_documents d USING(document_id)
            WHERE o.event_id=ANY(:ids) AND o.state='processing'
            FOR UPDATE OF o SKIP LOCKED
        """), dict(ids=list(owned))).mappings().all()
        batch = []
        for row in rows:
            if owned[row.event_id] != row.attempts:
                continue
            if row.operation == "upsert" and (row.version != row.document_version or row.dirty):
                db.execute(text("UPDATE rag_outbox SET state='superseded' WHERE event_id=:id"),
                           dict(id=row.event_id))
                continue
            if row.operation == "upsert":
                case = db.get(Complaint, row.complaint_id)
                if not case or snapshot(db, case) != row.fields:
                    # A policy or template may have changed since enqueueing.
                    db.execute(text("SELECT rag_touch(:cid)"), dict(cid=row.complaint_id))
                    db.execute(text("UPDATE rag_outbox SET state='superseded' WHERE event_id=:id"),
                               dict(id=row.event_id))
                    continue
            batch.append(dict(event_id=str(row.event_id), operation=row.operation,
                              document_id=str(row.document_id), document_version=row.document_version,
                              **row.fields))
        if not batch:
            return 0
        results, reason, permanent = send(client, batch)
        event_attempts = {str(k): v for k, v in owned.items()}
        for event in batch:
            eid = event["event_id"]
            result = results.get(eid)
            error = None
            if result in ("accepted", "duplicate"):
                state = "delivered"
            elif result == "stale":
                state, error = "stale", "stale"
            elif permanent or result == "rejected":
                state, error = "failed", "rejected" if result == "rejected" else reason
            else:
                state, error = "retry", reason
            attempts = event_attempts[eid]
            delay = min(3600, 5 * 2 ** min(10, attempts - 1)) + random.random()
            db.execute(text("""
                UPDATE rag_outbox SET state=:state, last_error=COALESCE(:error,last_error),
                    error_at=CASE WHEN CAST(:error AS text) IS NULL THEN error_at ELSE clock_timestamp() END,
                    due_at=clock_timestamp()+:delay * interval '1 second',
                    delivered_at=CASE WHEN :state='delivered' THEN clock_timestamp() END
                WHERE event_id=CAST(:id AS uuid)
            """), dict(state=state, error=error, delay=delay, id=eid))
            if error:
                log.warning(json.dumps(dict(event_id=eid, state=state, error=error, attempts=attempts)))
        return len(batch)


def status(factory):
    with factory() as db:
        return dict(db.execute(text("""
            SELECT count(*) FILTER(WHERE state='pending') pending,
                count(*) FILTER(WHERE state='processing') processing,
                count(*) FILTER(WHERE state='retry') retry,
                count(*) FILTER(WHERE state='delivered') delivered,
                count(*) FILTER(WHERE state='failed') failed,
                count(*) FILTER(WHERE state='stale') stale,
                max(delivered_at) last_success, max(error_at) last_error_at,
                (SELECT last_error FROM rag_outbox WHERE error_at IS NOT NULL
                 ORDER BY error_at DESC LIMIT 1) last_error,
                (SELECT count(*) FROM rag_documents WHERE dirty) awaiting_review
            FROM rag_outbox
        """)).mappings().one())


def make_client(cfg, transport=None):
    key = cfg.rag_sync_key.get_secret_value() if cfg.rag_sync_key else ""
    if (not cfg.ai_base_url or not key.strip() or not key.isascii() or not key.isprintable()
            or key != key.strip() or (cfg.ai_api_key and key == cfg.ai_api_key.get_secret_value())):
        raise SystemExit("Configure AI base URL and a separate RAG sync key")
    timeout = httpx.Timeout(cfg.rag_read_timeout_seconds, connect=cfg.rag_connect_timeout_seconds)
    return httpx.Client(base_url=cfg.ai_base_url, headers={"X-RAG-Sync-Key": key},
                        timeout=timeout, trust_env=False, transport=transport)


def main():
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group()
    for arg in ("--once", "--status", "--retry-failed"):
        group.add_argument(arg, action="store_true")
    args = parser.parse_args()
    factory = get_session_factory()
    if args.status:
        print(json.dumps(status(factory), default=str))
        return
    if args.retry_failed:
        with factory.begin() as db:
            db.execute(text("UPDATE rag_outbox SET state='retry', due_at=now() WHERE state='failed'"))
        return
    with make_client(get_settings()) as client:
        heartbeat = 0
        while True:
            try:
                count = reconcile(factory)
                claims = claim(factory)
                deliver(factory, client, claims)
                if time.monotonic() >= heartbeat or args.once:
                    log.info(json.dumps(dict(worker="running", **status(factory)), default=str))
                    heartbeat = time.monotonic() + 60
                if args.once:
                    return
                if not claims and count < 100:
                    time.sleep(3)
            except Exception as exc:
                log.error(json.dumps(dict(worker="degraded", error=type(exc).__name__)))
                if args.once:
                    raise SystemExit(1) from None
                time.sleep(15)


if __name__ == "__main__":
    main()

