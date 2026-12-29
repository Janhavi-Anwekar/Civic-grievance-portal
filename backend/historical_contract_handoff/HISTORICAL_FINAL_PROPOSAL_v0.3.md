# JanSetu × GrievanceAI | Historical case search

**Draft 0.3 · Amended after backend review · Areas 1, 2 and 5 approved in design only · Overall approval pending**

[OpenAPI 3.1](HISTORICAL_FINAL_PROPOSAL_v0.3.openapi.json) · [Reconciliation and validation](HISTORICAL_RECONCILIATION_REPORT.md)

JanSetu PostgreSQL remains the source of truth. JanSetu controls access and interprets evidence. GrievanceAI returns synthetic candidate references only. During evaluation, keep JanSetu’s existing local results authoritative. Examples below are synthetic and independent unless explicitly linked. Neither release labels nor templates in examples imply approval.

## 1. Trust boundary and operations

| Proposed POST on private Tailscale host http://100.93.194.76:8000 | Header | Caller |
|---|---|---|
| /api/historical/sync | X-Historical-Sync-Key | Admin-authorized JanSetu delivery worker |
| /api/historical/reconcile | X-Historical-Sync-Key | Same worker, read-only state checks |
| /api/historical/retrieve | X-Historical-Retrieval-Key | JanSetu officer service only |

The two proposed settings are `GRIEVANCE_AI_HISTORICAL_SYNC_KEY` and `GRIEVANCE_AI_HISTORICAL_RETRIEVAL_KEY`. Use distinct server-side scopes isolated from every existing key. Require one correct header, constant-time comparison, fail closed for absent configuration, wrong, reused or duplicate keys. Limit network access to the backend node. No public route, browser or direct staff requests to AI. Service credentials authenticate JanSetu and confer no staff role.

**Synchronization.** JanSetu verifies administrator session, CSRF and release authority before approving a snapshot, replacement or delivery job. Bind approval to the manifest and record the audit locally. The worker may retry within that scope and must automatically withdraw revoked records under the standing privacy mandate. No officer-initiated sync. An ordinary local import grants no remote authority. Each audited grant must name the manifest, permitted operations and expiry time. Check it on every ordinary send and retry. Expiry or revocation stops ordinary delivery immediately. Preserve required withdrawals and their reconciliation under the standing privacy mandate.

**Retrieval.** Before dispatch and again after waiting, JanSetu checks active officer session and role, assignment to that exact open complaint, officer department matching the current owning department and approved catalog pair, no transfer pending, eligible case status, supported template, classification consistency, privacy and auto_resolution_allowed. Recheck historical row visibility too. Skip admin-only views, unassigned cases, submission-time prefetch and any failed gate. Discard responses if assignment, eligibility or release changes. Admins retain existing local reads. Run remote evaluation outside the officer response path.

Keep JanSetu’s local import, stats, search, detail and recommendations routes and staff guards unchanged. Keep `/api/rag/sync`, `/api/rag/retrieve`, their data, credentials and UI separate. Fix the AI collection to `jansetu_historical_cases` with dedicated storage and vector IDs scoped by source, release and historical ID. No cross-collection fallback, collection selector or automatic closure.

## 2. Wire and privacy

UTF-8 application/json with one Content-Length. Reject chunked transfer, unknown envelope fields, malformed JSON, duplicate object names anywhere, coercion and nonfinite numbers. The OpenAPI schemas define required keys and types. All successful envelopes echo source, dataset_version and request_id exactly. Use SYNTHETIC_DEMO only, a jointly pinned 1–64 character release slug and a fresh lowercase random UUIDv4 per HTTP attempt. Never derive correlation from a citizen or complaint.

JanSetu maps data_origin to source, historical sanitized_problem to problem and query_for(...).responsible_department_id to department_id. Only exact preapproved historical templates on sync and fixed lookup templates on retrieval, each allowlisted per route and catalog pair, 1–2000 nonblank characters without controls. A literal [location] token may be approved. No actual location. Revalidate department name, routing and source locally. Apply row and master sensitivity and identity-hiding exclusions first, retaining all rejection reasons locally. AI checks the permitted catalog and templates independently. No raw input, local terms, current IDs, staff identity, session, notes, actions, feedback, dates, outcomes or geographic attributes cross the boundary. Never serialize entire ORM or query objects. Never log secrets or content.

## 3. Two-stage sync validation

**Stage 1, whole request.** Authenticate, check media and byte bounds, parse strictly, validate SyncRequest and release before writes. records is an array of 1–50 unrestricted JSON values, target 25, maximum 1 MiB total. Structural parse errors including duplicate keys inside a row invalidate the entire body. No per-item response on request errors. Never bind SenderBatch as the server envelope.

**Stage 2, records.** Producers preflight SenderBatch. The server independently applies ValidRecord and business checks in array order. A malformed element, including null, gets its own rejection. Only a valid upsert adds category_id, department_id and problem. Delete uses only the four identity and operation fields even when routing or privacy now forbids an upsert. No extra fields. Process same-ID items sequentially under serialized version checks. Commit valid siblings and receipts atomically. On storage failure roll back and send 503. HTTP 200 includes exactly one ordered result per position even if every record is rejected. Echo only syntactically validated event_id, grievance_id and submitted document_version. Use null independently for each invalid or absent one.

### Example · valid upsert, invalid version, valid delete
```json
{
  "source": "SYNTHETIC_DEMO",
  "dataset_version": "demo-v1",
  "request_id": "42a78144-9123-4b20-afe5-127c1065b1f3",
  "records": [
    {
      "grievance_id": "GRV-00000",
      "category_id": "C003",
      "department_id": "D002",
      "problem": "Water is leaking continuously from a pipeline near [location].",
      "operation": "upsert",
      "event_id": "a621dcbb-b286-47d8-9a9c-deceb443fabc",
      "document_version": 1
    },
    {
      "event_id": "58a5d203-46f1-41dc-8d86-458b04ec398e",
      "operation": "delete",
      "grievance_id": "GRV-90003",
      "document_version": 0
    },
    {
      "event_id": "b5ab2b9f-7f16-45f1-9126-b04b0be6cfff",
      "operation": "delete",
      "grievance_id": "GRV-90002",
      "document_version": 3
    }
  ]
}
```
### HTTP 200 · only the middle item is rejected
```json
{
  "source": "SYNTHETIC_DEMO",
  "dataset_version": "demo-v1",
  "request_id": "42a78144-9123-4b20-afe5-127c1065b1f3",
  "results": [
    {
      "event_id": "a621dcbb-b286-47d8-9a9c-deceb443fabc",
      "grievance_id": "GRV-00000",
      "document_version": 1,
      "status": "accepted"
    },
    {
      "event_id": "58a5d203-46f1-41dc-8d86-458b04ec398e",
      "grievance_id": "GRV-90003",
      "document_version": null,
      "status": "rejected",
      "reason": "invalid_record"
    },
    {
      "event_id": "b5ab2b9f-7f16-45f1-9126-b04b0be6cfff",
      "grievance_id": "GRV-90002",
      "document_version": 3,
      "status": "accepted"
    }
  ]
}
```

| Receipt | Consequence |
|---|---|
| accepted | Durable staging and receipt committed. Schedule work and reconcile. |
| duplicate | Exact previously accepted event. Reconcile its current state. |
| stale | Different event with equal or lower version, reason version_not_newer. Investigate ledger drift. |
| rejected | invalid_record, catalog_mismatch, excluded_by_policy, unapproved_template or event_id_conflict. No mutation for this item. |

Verify the entire response schema, echoes, length, positions, IDs, versions and reason combinations before advancing any delivery entry. A malformed or missing 200 receipt leaves the entire batch uncertain. Reconcile each valid reference separately under §4 before replay. Never blindly resend the original batch. Never infer success from status code alone.

## 4. Confirm actual indexing and deletion

**Approved design, pending implementation authorization.** POST /api/historical/reconcile is read-only. Send 1–50 exact references, 1 MiB maximum. The entire checks array must be valid. Unknown release returns 409. Unknown reference in an authorized release is an observation, not an error. The following request checks the accepted siblings above.
```json
{
  "source": "SYNTHETIC_DEMO",
  "dataset_version": "demo-v1",
  "request_id": "a493c865-1fb5-417b-b50b-b1f126c450b9",
  "checks": [
    {
      "event_id": "a621dcbb-b286-47d8-9a9c-deceb443fabc",
      "grievance_id": "GRV-00000",
      "document_version": 1,
      "operation": "upsert"
    },
    {
      "event_id": "b5ab2b9f-7f16-45f1-9126-b04b0be6cfff",
      "grievance_id": "GRV-90002",
      "document_version": 3,
      "operation": "delete"
    }
  ]
}
```
### HTTP 200 · confirmed completion
```json
{
  "source": "SYNTHETIC_DEMO",
  "dataset_version": "demo-v1",
  "request_id": "a493c865-1fb5-417b-b50b-b1f126c450b9",
  "results": [
    {
      "event_id": "a621dcbb-b286-47d8-9a9c-deceb443fabc",
      "grievance_id": "GRV-00000",
      "document_version": 1,
      "operation": "upsert",
      "state": "indexed"
    },
    {
      "event_id": "b5ab2b9f-7f16-45f1-9126-b04b0be6cfff",
      "grievance_id": "GRV-90002",
      "document_version": 3,
      "operation": "delete",
      "state": "deleted"
    }
  ]
}
```

Return exactly one ordered observation per check from a consistent ledger view. Echo source, release, request correlation and each event ID, historical ID, version and operation. Ignore no mismatches. Discard malformed responses and repeat the read. Never return record text.

| State | Required evidence and response |
|---|---|
| queued | Accepted work awaiting pickup or a scheduled transient retry. Poll again. |
| processing | Worker holds the current attempt. Recover interrupted leases to queued. |
| indexed | Current upsert only. Vector write succeeded, read-back confirms namespace, ID and version, then a conditional ledger commit confirms the version is still current. |
| deleted | Current delete only. Prior writers have drained, vector removal succeeded, exact-ID read-back confirms absence and durable tombstone remains. |
| failed | Include retryable and safe reason embedding_unavailable, index_unavailable, policy_blocked or internal_error. Retry temporary failures with bounded backoff. Permanent failures require operator review. |
| superseded | Exact accepted event exists but a newer version owns the document. Follow the successor to its required terminal state. If absent locally, stop and investigate drift. Never count this as deletion. |
| unknown | No exact accepted tuple. Apply the separate delete and upsert rules below. Never infer absence of the vector. |

Accepted is a receipt, queued is the initial work state. Processing may finish before the first poll. Serialize mutations per document, recheck version before writes and after read-back, and suppress superseded or withdrawn versions immediately. A crash after a vector mutation is recovered by idempotent retry and read-back. Poll after 2, 4, 8 seconds then every 30 seconds while unresolved. Persist unresolved references across restarts and escalate after 15 minutes. Timeouts, duplicate receipts and absence from search results never prove completion.

### Recovery decision by operation and owner

- **Unconfirmed delete.** JanSetu keeps the withdrawal obligation and suppresses display immediately. On timeout or malformed receipt, reconcile the exact tuple. If unknown, replay the same four-field delete with its original event ID and version and a fresh request ID while the mandate is current. This applies even if the source row is missing, removed or restricted. Use the retained ID-only journal, never sensitive text. If superseded, verify the successor. If withdrawal is still required and the successor is an upsert, fence it and issue a delete above every issued version. A 409 or missing successor requires operator reconciliation, never an assumed removal.
- **Unconfirmed upsert.** Only replay an unknown upsert when still current, authorized, eligible and permitted by the release phase. Otherwise cancel stale delivery. For privacy revocation suppress immediately, fence the uncertain upsert and issue a higher-version delete even if receipt was never confirmed. Do not transmit its text again.
- **Accepted work.** GrievanceAI owns retries for indexing and removal. Persist attempt count, next due time, lease and safe failure reason. Recover expired leases under the same accepted identity after restart. On temporary failure report failed with retryable=true, then automatically requeue under that identity using capped backoff. JanSetu polls and escalates, never creating a new version just to retry. A duplicate neither requeues work nor confirms completion.
- **Exhaustion or permanent error.** Report failed with retryable=false and retain the obligation. After remediation an authorized AI operator may audit and requeue the exact accepted work locally only after rechecking version, phase, authorization and current policy. No new HTTP operation is implied. If content must change, JanSetu issues an approved newer event or release. Never requeue barred upserts. Failed withdrawals remain suppressed and block cutover until physical deletion is confirmed. An exhausted retry budget does not cancel a privacy mandate.

## 5. Versioning, replay and interrupted release replacement

### Initial snapshot and event identity

1. Pin the release label, file SHA-256, master revision, eligible membership and both template manifests. Stage immutable approved row content or revision references as well as IDs so reused IDs cannot inherit older evidence. Preserve ordinary insert-only import. JanSetu’s existing single-ID model lacks the proposed snapshot pointers, ledger and counters. Separate historical persistence requires approval.
2. Quarantine conflicting duplicate source IDs. For every eligible member persist version 1, canonical event, stable event UUID and delivery state before dispatch. Send bounded chunks. Match the reconciliation ledger to the entire approved manifest before enabling reads. Never hardcode a row count.
3. Serialize per (source, dataset_version, grievance_id). For new events increment above the highest issued version across both operations, including uncertain deliveries. Range 1–9007199254740991, gaps allowed, no resets within a release. A same-release correction needs explicit approval and must stay inside the pinned manifest. Changed file, approved snapshot content or manifest requires a new release. A newer authorized upsert may restore eligibility only where the release permits it.
4. Keep an accepted-event ledger scoped by (source, dataset_version, event_id). Only committed acceptances reserve an ID. Keep the exact reference and SHA-256 of the full valid record serialized as compact UTF-8 JSON with sorted ASCII field names, literal Unicode, decimal integers and no extra whitespace. Use the equivalent of Python json.dumps(record, sort_keys=True, ensure_ascii=False, separators=(",", ":")). Include operation and every record field. Exclude envelope, fresh request ID and array position. Retain fingerprints, deletion receipts and high-water marks after text purge and retirement.
5. Within the authorized release phase perform strict item validation first. For a valid item compare accepted identity before checking version. Equal fingerprint returns duplicate without applying anything, even after supersession. Different fingerprint returns rejected/event_id_conflict. For a new ID, an equal or lower version returns stale/version_not_newer. Rejected or stale attempts reserve no new IDs. Enforce event uniqueness and version advancement atomically, including under concurrent batches.

### Durable release phases and cutover

| AI phase | Allowed operations |
|---|---|
| Staged | Authorized sync and reconciliation. No retrieval. |
| Active | Authorized sync, reconciliation and gated retrieval when both pointers agree. |
| Draining | ID-only withdrawals and reconciliation. Reject all upserts including delayed higher versions. No retrieval. |
| Retired | Reconciliation only. No writes, revival or retrieval. |

Use 409 dataset_version_mismatch for an unknown release or a whole operation unavailable in its phase. In draining, keep mixed-batch semantics. Reject each structurally valid upsert with rejected/excluded_by_policy before any replay check, even if previously accepted. Continue processing valid deletes. A fenced replay never revives old content.

1. **Prepare.** Record the membership and content diff, resolve reused, changed, removed and restricted IDs explicitly, obtain administrator approval and stage all new members in their new namespace. Record the outbox watermark, freeze ordinary changes and drain deltas. Continue mandatory withdrawals across every affected namespace.
2. **Fence.** Pause remote reads. Persist draining on the AI side before acknowledging the fence to operators. Serialize this transition with acceptance and worker writes. Invalidate queued old upserts and drain in-flight writers before confirming deletions. Recheck phase at worker commit. Withdraw every previously sent old ID, including reused and uncertain IDs. Never reuse old namespace vectors.
3. **Barrier.** Require exact deleted observations for each required current withdrawal and indexed for every eligible staged member. Recheck staged membership, content, high-water marks and privacy changes. A new restriction invalidates the barrier and requires another withdrawal and reconciliation. Unresolved failures, missing evidence or ledger drift block switching.
4. **Switch.** Atomically switch the approved PostgreSQL snapshot and local pointer. With remote reads still paused, operators activate the same release on AI and retire the drained release. Independently read both durable pointers and compare source, version, manifest digest and recorded barrier evidence. Record both confirmations in the deployment audit before resuming. Reconciliation alone cannot attest to the active pointer. No new public control route is proposed.
5. **Resume after interruption.** Recover the phase, watermark, highest issued versions, leases, outstanding withdrawals and pointer confirmations from durable state. Default to paused on missing evidence or disagreement. Resume the first incomplete step and recheck policy and barriers. If only one pointer changed, finish coordinated activation after validation. Do not rerun import, reset counters, replay barred content or roll back to a withdrawn snapshot. If evidence cannot be reconstructed, require operator repair or a newly approved release. Local eligible workflows remain available.

## 6. Retrieval · POST /api/historical/retrieve

64 KiB maximum, 1–5 requested matches. Only the active release is searchable.
```json
{
  "source": "SYNTHETIC_DEMO",
  "category_id": "C003",
  "department_id": "D002",
  "sanitized_problem": "Water pipeline leak",
  "limit": 5,
  "dataset_version": "demo-v1",
  "request_id": "42a78144-9123-4b20-afe5-127c1065b1f3"
}
```
### HTTP 200 · candidate reference
```json
{
  "source": "SYNTHETIC_DEMO",
  "dataset_version": "demo-v1",
  "request_id": "42a78144-9123-4b20-afe5-127c1065b1f3",
  "matches": [
    {
      "grievance_id": "GRV-00000",
      "score": 0.83,
      "document_version": 1
    }
  ]
}
```

Return matches=[] when no eligible match exists. Reject invalid routing or unapproved queries. AI searches exact category and department, checks authoritative indexed versions and excludes withdrawn or restricted rows. Use local qwen3-embedding:0.6b, 1024 dimensions. Rank approved templates by finite cosine similarity descending, ties by ID ascending. Proposed inclusive floor 0.60, maximum 1. No probability or evidence-of-success interpretation.

JanSetu rejects an entire malformed response including wrong source, release or correlation, duplicate IDs, excessive results, wrong order, unknown properties or invalid scores. Drop unknown, superseded, ineligible and misrouted IDs after joining on active release, historical ID and version. Recheck officer permissions. Keep the local English Jaccard top five, deduplication and newest-submission then ID tie-break authoritative. Measure overlap and template ties separately. Never blend scores. Preserve the local dashboard method, ready/excluded status and items.

## 7. Authoritative JanSetu classification

The supplied HISTORICAL_CLASSIFICATION_REFERENCE.md reproduces services/demo_import.py lines 37–51. The six labels below are local only. The OpenAPI extension x-jansetu-local-classification documents their order without adding a request or response property.

**Mapping.** For each eligible hit, resolve the historical ID and exact version against the active PostgreSQL snapshot. Use the validated row’s existing classification, actor, feedback and action. Never infer a classification from the similarity score, match position or Closed status. Drop a hit if its local row cannot be validated. Preserve JanSetu’s existing local dashboard contract.

**Intake before classification.** JanSetu trims strings and validates synthetic origin, dates, required metadata, privacy and master routing before calling classify. Map status directly, resolution_actor to actor, ai_auto_closed to auto (case-insensitive TRUE/FALSE parsed as Boolean), citizen_feedback to feedback and resolution_text to action. Status, actor and feedback comparisons are case-sensitive. Empty action and feedback become null only after classification.

```python
import re

FINAL = {"Resolved", "Closed"}
FEEDBACK = {"Satisfied", "Partially satisfied", "Not satisfied", "No feedback received", "Not yet provided", ""}
MISSING = {"", "-", "n/a", "none", "null", "pending", "done", "resolved", "closed", "not provided"}
```

Open rows require NOT_RESOLVED, auto false and no resolution date. Submitted also requires an empty action. Reject open AI rows. Only Resolved or Closed rows can reach rules 3–6 through validation. Require a human or demo AI actor, resolution date on or after submission, and an action outside MISSING with at least three ASCII-letter sequences. Reject missing or invalid final actions instead of assigning a fallback label.

**First match wins.** Apply exactly the supplied function after validation.

| Priority | Local value | Trigger |
|---|---|---|
| 1 | `submitted` | Submitted, regardless of feedback. Similar issue only. |
| 2 | `ongoing` | In Progress, with or without documented progress. |
| 3 | `unsuccessful` | Not satisfied, including AI or auto-closed rows. Retain the AI badge separately. |
| 4 | `ai_demo` | auto is true or actor is AI_SYSTEM_DEMO. Keep partial feedback visible. |
| 5 | `strong` | HUMAN_OFFICER, Satisfied and a match in the action using the exact search below. |
| 6 | `caution` | Every remaining valid case, including partial or absent human feedback or no matching phrase. |

### Supplied function, reproduced unchanged for review

```python
def classify(status, actor, auto, feedback, action):
    if status == "Submitted":
        return "submitted"
    if status == "In Progress":
        return "ongoing"
    if feedback == "Not satisfied":
        return "unsuccessful"
    if auto or actor == "AI_SYSTEM_DEMO":
        return "ai_demo"
    # Referrals and work orders do not establish that work was performed.
    performed = re.search(r"\b(check recorded|maintenance action recorded|repaired|replaced|cleared|restored|cleaned)\b",
                          action, re.I)
    if actor == "HUMAN_OFFICER" and feedback == "Satisfied" and performed:
        return "strong"
    return "caution"
```

**Exact keyword semantics.** The keyword search ignores case and respects word boundaries. It does not interpret negation. “Road not repaired yet” matches, as does a scheduling note containing “maintenance action recorded”. “Inspection task scheduled” alone does not match. Preserve the exact label while displaying “Synthetic demonstration · Not independently verified”. Never infer that the intervention succeeded, copy an action, or close a current complaint. The ten synthetic strong rows all have a human actor, false auto flag, satisfied feedback and final status. Six match “maintenance action recorded” next to scheduling language and four match “check recorded”. See the reconciliation report for each ID. No evidence-of-completion test is added. Any future change requires separate approval, tests and a reclassification decision.

## 8. Common errors and operations

Only one error field, for example
```json
{
  "error": "unauthorized"
}
```

| HTTP | error |
|---|---|
| 400 | invalid_request |
| 401 | unauthorized |
| 409 | dataset_version_mismatch |
| 413 | too_large |
| 415 | unsupported_media_type |
| 429 | busy |
| 503 | service_unavailable |

Propose independent 5 s connect, 15 s sync/reconciliation read and 60 s retrieval read. Retry transport failures, 429 and 503 after 2/4/8 s plus jitter, subject to §4 reconciliation and current authorization before any delivery replay. Persist unresolved work after exhaustion. Correct other errors before retry. Do not block officer responses. No network calls until approval.
