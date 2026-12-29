"""Historical-only worker. Run from backend with python -m scripts.historical_worker."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import random
import time

from sqlalchemy import text

from config.settings import get_settings
from db.session import get_session_factory
from services.historical_client import HistoricalError, canonical, post, secret
from services.historical_release import allowed, current, digest, event, manifest, release_status, snapshot


def save(db, e, state, delay, error=None, failures=0):
    db.execute(text("""UPDATE historical_events SET state=:state, error=:error,
        updated_at=clock_timestamp(), failures=:failures,
        due_at=clock_timestamp()+:delay * interval '1 second' WHERE event_id=:id"""),
        dict(id=e.event_id, state=state, delay=delay, error=error, failures=failures))


def handle(db, e, reply, sending):
    delay = (2, 4, 8)[e.polls] if e.polls < 3 else 30
    if sending:
        status = reply["status"]
        if status in ("accepted", "duplicate"):
            save(db, e, "checking", delay)
        else:
            save(db, e, "blocked", 0, reply["reason"])
        return
    state = reply["state"]
    if state == "unknown":
        # Original identity only. Recheck the current mandate on the next cycle.
        if e.attempts >= 4:
            save(db, e, "blocked", 0, "unknown_exhausted")
        else:
            save(db, e, "pending", 0)
    elif state == "superseded":
        # Only high-water events are polled. An unseen successor means drift.
        save(db, e, "blocked", 0, "missing_successor")
    elif state == "failed":
        # Only the AI worker/operator can requeue accepted jobs.
        save(db, e, "failed", delay if reply["retryable"] else 30, reply["reason"])
    else:
        save(db, e, state, delay)


def process(db, release, cfg, transport=None):
    r = release.release
    if digest(release.manifest) != release.pin:
        raise HistoricalError("manifest_drift")
    data = {} if release.phase == "draining" else snapshot(db)
    now = datetime.now(timezone.utc)
    ordinary = release.expires_at > now and not any(e.state == "blocked" for e in current(db, r))
    events = current(db, r)
    for e in events:
        if e.operation == "upsert" and not allowed(release.manifest, e.grievance_id, data):
            event(db, r, e.grievance_id, e.document_version + 1)
    db.commit()
    events = current(db, r)
    # Prioritize withdrawals. A claim is committed as uncertain before HTTP.
    due = sorted((e for e in events if e.state not in ("indexed", "deleted", "blocked")
                  and e.due_at <= now and (ordinary or e.operation == "delete")),
                 key=lambda e: (e.operation != "delete", e.due_at))
    if not due:
        return False
    sending = due[0].state == "pending"
    batch = [e for e in due if (e.state == "pending") == sending and e.operation == due[0].operation][:25]
    records = []
    for e in batch:
        record = dict(event_id=str(e.event_id), grievance_id=e.grievance_id,
                      operation=e.operation, document_version=e.document_version)
        if sending:
            if e.operation == "upsert":
                record.update(data[e.grievance_id])
            if digest(record) != e.fingerprint:
                raise HistoricalError("ledger_drift")
        records.append(record)
        db.execute(text("""UPDATE historical_events SET state='checking',
            attempts=attempts+:sent, polls=polls+:poll, started_at=coalesce(started_at,now()),
            due_at=now()+interval '2 seconds' WHERE event_id=:id"""),
            dict(sent=int(sending), poll=int(not sending), id=e.event_id))
    db.commit()
    if batch[0].operation == "upsert" and release.expires_at <= datetime.now(timezone.utc):
        return False
    try:
        replies = post(cfg, "sync" if sending else "reconcile", r, records, transport)
    except HistoricalError as exc:
        for e in batch:
            n = e.failures + 1
            if exc.reason in ("transport", "protocol", "http_429", "http_503") and n <= 3:
                save(db, e, "checking", (2, 4, 8)[n-1] + random.random(), exc.reason, n)
            else:
                save(db, e, "blocked", 0, exc.reason, n)
        db.commit()
        print(json.dumps(dict(error=exc.reason, affected=len(batch))), flush=True)
        return False
    for e, reply in zip(batch, replies):
        handle(db, e, reply, sending)
    db.commit()
    return True


def cycle(factory, cfg, transport=None):
    # The separate transaction serializes worker calls with admin transitions,
    # while the event journal survives a crash at any point during HTTP.
    with factory.begin() as lock, factory() as db:
        if not lock.execute(text("SELECT pg_try_advisory_xact_lock(174236091)")).scalar():
            return False
        releases = db.execute(text("""SELECT * FROM historical_releases
            WHERE phase <> 'retired' ORDER BY phase='draining' DESC""")).mappings().all()
        work = False
        for release in releases:
            work = process(db, release, cfg, transport) or work
        return work


def main():
    parser = argparse.ArgumentParser()
    cmd = parser.add_subparsers(dest="cmd", required=True)
    make = cmd.add_parser("manifest")
    make.add_argument("release")
    make.add_argument("output", type=Path)
    for name, maximum in (("attempts", 100), ("seconds", 86400), ("resets", 20)):
        make.add_argument("--"+name, required=True, type=int,
                          choices=range(int(name != "resets"), maximum+1), metavar=name.upper())
    cmd.add_parser("dev-check").add_argument("export", type=Path)
    cmd.add_parser("status")
    cmd.add_parser("run").add_argument("--once", action="store_true")
    args = parser.parse_args()
    factory = get_session_factory()
    if args.cmd == "manifest":
        with factory() as db:
            db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
            data = manifest(db, args.release, dict(attempts=args.attempts, seconds=args.seconds, resets=args.resets))
            with args.output.open("xb") as f:
                f.write(canonical(data))
            print(json.dumps(dict(pin=digest(data), members=len(data["members"]), queries=len(data["queries"]))))
        return
    cfg = get_settings()
    try:
        secret(cfg, False)
    except HistoricalError:
        print("Dedicated historical credentials or server configuration unavailable")
        if args.cmd == "run":
            raise SystemExit(1)
    if args.cmd == "dev-check":
        from services.historical_dev import reconcile
        try:
            counts = reconcile(factory, cfg, args.export)
        except (HistoricalError, OSError, ValueError, TypeError, KeyError, RecursionError) as exc:
            raise SystemExit(getattr(exc, "reason", "Invalid development export or manifest")) from None
        print(json.dumps(counts))
        if set(counts) - {"indexed", "deleted"}:
            raise SystemExit(1)
        return
    if cfg.historical_dev_mode and args.cmd == "run":
        raise SystemExit("Development mode only supports dev-check, not delivery")
    heartbeat = 0
    while True:
        try:
            busy = args.cmd == "run" and cycle(factory, cfg)
            if time.monotonic() >= heartbeat:
                with factory() as db:
                    print(json.dumps([release_status(db, r) for r in db.execute(
                        text("SELECT release FROM historical_releases")).scalars()], default=str), flush=True)
                heartbeat = time.monotonic() + 60
            if args.cmd == "status" or args.once:
                return
            if not busy:
                time.sleep(2)
        except Exception as exc:
            print(json.dumps(dict(worker="degraded", error=type(exc).__name__)), flush=True)
            if args.cmd == "status" or args.once:
                raise SystemExit(1) from None
            time.sleep(15)


if __name__ == "__main__":
    main()
