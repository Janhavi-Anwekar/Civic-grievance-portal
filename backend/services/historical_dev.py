"""Read-only adoption of an existing development index. Never issue sync events."""
import json
import os
from collections import Counter
from pathlib import Path
from tempfile import NamedTemporaryFile
from time import sleep, time
from types import SimpleNamespace

from sqlalchemy import text

from services.historical_client import (HistoricalError, post, require, unique, validate_batch)
from services.historical_release import digest, manifest

RELEASE = "jansetu-demo-v1"
COLLECTION = "jansetu_historical_cases_dev"
PIN = "efc5225fcbcc61f3100f2e45b8a570a00dfb3fd5c809b5be4d76272ad10b79bf"
CANDIDATE = Path(__file__).resolve().parents[1] / "historical_candidate.json"


def receipt_path():
    return Path(os.environ["LOCALAPPDATA"]) / "JanSetu" / "historical-dev-receipts.json"


def read(path):
    require(path.stat().st_size <= 1048576)
    return json.loads(path.read_bytes(), object_pairs_hook=unique)


def validate(export, approved):
    require(isinstance(export, dict) and digest(approved) == PIN and set(export) == {
        "collection", "dataset_version", "manifest_sha256", "checks"})
    require(export["collection"] == COLLECTION and export["dataset_version"] == RELEASE
            and export["manifest_sha256"] == PIN)
    checks = export["checks"]
    require(isinstance(checks, list) and len(checks) == len(approved["members"]))
    require(all(isinstance(x, dict) for x in checks))
    for i in range(0, len(checks), 25):
        validate_batch("reconcile", checks[i:i + 25])
    require(len({x["event_id"] for x in checks}) == len(checks))
    mapping = {x["grievance_id"]: x for x in checks}
    require(mapping.keys() == approved["members"].keys())
    return mapping


def reconcile(factory, cfg, path, transport=None):
    require(cfg.environment == "development" and cfg.historical_dev_mode)
    export = read(path)
    with factory() as db:
        db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY"))
        approved = manifest(db, RELEASE, dict(attempts=5, seconds=900, resets=1))
    validate(export, approved)
    require(digest(read(CANDIDATE)) == PIN)
    dest = receipt_path()
    dest.parent.mkdir(parents=True, exist_ok=True)
    # Invalidate old evidence before polling. Only publish a complete snapshot.
    def publish(data):
        with NamedTemporaryFile(dir=dest.parent, delete=False) as f:
            f.write(json.dumps(data).encode())
        os.replace(f.name, dest)

    publish({})
    counts = Counter()
    started = int(time())
    for i in range(0, len(export["checks"]), 25):
        batch = export["checks"][i:i + 25]
        for attempt in range(5):
            require(time() - started < 900)
            try:
                replies = post(cfg, "reconcile", RELEASE, batch, transport)
                break
            except HistoricalError as exc:
                if attempt == 4 or exc.reason not in {"transport", "http_429", "http_502", "http_503", "http_504"}:
                    raise
                sleep((2, 4, 8, 30)[attempt])
        counts.update(r["state"] for r in replies)
    if counts["indexed"] + counts["deleted"] == len(export["checks"]):
        publish(dict(export=export, checked_at=started))
    return dict(counts)


def active(cfg):
    require(cfg.environment == "development" and cfg.historical_dev_mode)
    evidence = read(receipt_path())
    require(isinstance(evidence, dict) and 0 <= time() - evidence["checked_at"] < 86400)
    approved = read(CANDIDATE)
    checks = validate(evidence["export"], approved)
    return SimpleNamespace(release=RELEASE, pin=PIN, manifest=approved, checks=checks,
                           generation=digest(evidence))


def confirm(cfg, release, hits, transport):
    # Recheck only matching live versions to suppress subsequent withdrawals.
    checks = []
    for hit in hits:
        row = release.checks.get(hit["grievance_id"])
        if row and row["operation"] == "upsert" and row["document_version"] == hit["document_version"]:
            checks.append(row)
    if not checks:
        return {}
    replies = post(cfg, "reconcile", RELEASE, checks, transport)
    return {r["grievance_id"]: r["document_version"] for r in replies if r["state"] == "indexed"}
