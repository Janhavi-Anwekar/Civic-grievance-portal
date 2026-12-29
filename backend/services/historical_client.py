"""Private historical v0.3 transport. No verified-RAG fallback or HTTP retries."""
import json
import math
import re
from uuid import uuid4

import httpx

ORIGIN = "http://100.93.194.76:8000"
SOURCE = "SYNTHETIC_DEMO"
LIMIT = 9007199254740991
ERRORS = {"invalid_record", "catalog_mismatch", "excluded_by_policy", "unapproved_template", "event_id_conflict"}


class HistoricalError(Exception):
    def __init__(self, reason):
        self.reason = reason
        super().__init__(reason)


def require(ok):
    if not ok:
        raise HistoricalError("protocol")


def canonical(data):
    return json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()


def secret(cfg, retrieval):
    def read(value):
        return value.get_secret_value() if value else ""
    keys = [read(cfg.historical_sync_key), read(cfg.historical_retrieval_key)]
    other = [read(cfg.rag_sync_key), read(cfg.rag_retrieval_key), read(cfg.ai_api_key)]
    if ((cfg.ai_base_url or "").rstrip("/") != ORIGIN or keys[0] == keys[1]
            or any(not k or not k.isascii() or not k.isprintable() or k != k.strip()
                   or k in other for k in keys)):
        raise HistoricalError("configuration")
    return keys[int(retrieval)]


def unique(pairs):
    result = dict(pairs)
    require(len(result) == len(pairs))
    return result


def valid_version(value):
    return type(value) is int and 1 <= value <= LIMIT


def reference(record):
    return {k: record[k] for k in ("event_id", "operation", "grievance_id", "document_version")}


def validate_batch(path, rows):
    require(1 <= len(rows) <= 50)
    for row in rows:
        require(re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}", row["event_id"])
                and re.fullmatch(r"GRV-[0-9]{5}", row["grievance_id"])
                and valid_version(row["document_version"]) and row["operation"] in ("upsert", "delete"))
        keys = set(reference(row))
        if path == "sync" and row["operation"] == "upsert":
            keys.update(("category_id", "department_id", "problem"))
            validate_pair(row, row["problem"])
        require(set(row) == keys)


def validate_pair(row, problem):
    require(re.fullmatch("C[0-9]{3}", row["category_id"]) and re.fullmatch("D[0-9]{3}", row["department_id"])
            and isinstance(problem, str) and problem.strip() and len(problem) <= 2000 and problem.isprintable())


def receipts(path, records, results):
    require(isinstance(results, list) and len(results) == len(records))
    for sent, reply in zip(records, results):
        require(isinstance(reply, dict) and valid_version(reply.get("document_version")))
        expected = reference(sent)
        if path == "sync":
            del expected["operation"]
            status = reply.get("status")
            require(status in ("accepted", "duplicate", "stale", "rejected"))
            expected["status"] = status
            if status == "stale":
                expected["reason"] = "version_not_newer"
            elif status == "rejected":
                require(reply.get("reason") in ERRORS)
                expected["reason"] = reply["reason"]
        else:
            state = reply.get("state")
            terminal = "indexed" if sent["operation"] == "upsert" else "deleted"
            require(state in ("queued", "processing", "unknown", "superseded", "failed", terminal))
            expected["state"] = state
            if state == "failed":
                require(type(reply.get("retryable")) is bool and reply.get("reason") in (
                    "embedding_unavailable", "index_unavailable", "policy_blocked", "internal_error"))
                expected.update(retryable=reply["retryable"], reason=reply["reason"])
        require(expected == reply)
    return results


def candidates(rows):
    require(isinstance(rows, list) and len(rows) <= 5)
    seen = set()
    for hit in rows:
        require(isinstance(hit, dict) and set(hit) == {"document_version", "grievance_id", "score"})
        gid, score = hit["grievance_id"], hit["score"]
        require(isinstance(gid, str) and re.fullmatch("GRV-[0-9]{5}", gid) and gid not in seen
                and type(score) in (int, float) and math.isfinite(score) and 0.60 <= score <= 1
                and valid_version(hit["document_version"]))
        seen.add(gid)
    require(rows == sorted(rows, key=lambda r: (-r["score"], r["grievance_id"])))
    return rows


def post(cfg, path, release, payload, transport=None):
    require(path in ("sync", "reconcile", "retrieve") and re.fullmatch("[a-z0-9][a-z0-9._-]{0,63}", release))
    retrieval = path == "retrieve"
    if retrieval:
        require(set(payload) == {"category_id", "department_id", "sanitized_problem", "limit"}
                and type(payload["limit"]) is int and payload["limit"] == 5)
        validate_pair(payload, payload["sanitized_problem"])
    else:
        validate_batch(path, payload)
    meta = dict(source=SOURCE, dataset_version=release, request_id=str(uuid4()))
    data = payload if retrieval else {"records" if path == "sync" else "checks": payload}
    body = canonical({**meta, **data})
    require(len(body) <= (65536 if retrieval else 1048576))
    header = "X-Historical-Retrieval-Key" if retrieval else "X-Historical-Sync-Key"
    headers = {header: secret(cfg, retrieval), "Content-Type": "application/json"}
    try:
        timeout = httpx.Timeout(60 if retrieval else 15, connect=5)
        with httpx.Client(timeout=timeout, trust_env=False, transport=transport, follow_redirects=False) as client:
            with client.stream("POST", ORIGIN + "/api/historical/" + path, content=body, headers=headers) as res:
                if res.status_code != 200:
                    raise HistoricalError("http_" + str(res.status_code))
                require(res.headers.get("content-type", "").split(";")[0].strip().lower() == "application/json")
                raw = bytearray()
                for chunk in res.iter_bytes():
                    raw.extend(chunk)
                    require(len(raw) <= 1048576)
        reply = json.loads(raw.decode("utf-8"), object_pairs_hook=unique)
        field = "matches" if retrieval else "results"
        require(isinstance(reply, dict) and set(reply) == set(meta) | {field}
                and all(reply[k] == v for k, v in meta.items()))
        return candidates(reply[field]) if retrieval else receipts(path, payload, reply[field])
    except httpx.HTTPError:
        raise HistoricalError("transport") from None
    except (ValueError, TypeError, KeyError, OverflowError, RecursionError):
        raise HistoricalError("protocol") from None
