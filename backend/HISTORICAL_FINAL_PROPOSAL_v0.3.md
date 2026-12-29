# JanSetu × GrievanceAI | Historical case search

**Draft 0.3 · Proposed for bilateral review · No approval or implementation**

[OpenAPI 3.1](HISTORICAL_FINAL_PROPOSAL_v0.3.openapi.json) · [Reconciliation and validation](HISTORICAL_RECONCILIATION_REPORT.md)

JanSetu controls access and interprets evidence. GrievanceAI returns synthetic candidate references only. During evaluation, keep JanSetu’s existing local results authoritative. Examples below are synthetic and independent unless explicitly linked. Neither release labels nor templates in examples imply approval.

## 1. Trust boundary and operations

| Proposed POST on private Tailscale host http://100.93.194.76:8000 | Header | Caller |
|---|---|---|
| /api/historical/sync | X-Historical-Sync-Key | Admin-authorized JanSetu delivery worker |
| /api/historical/reconcile | X-Historical-Sync-Key | Same worker, read-only state checks |
| /api/historical/retrieve | X-Historical-Retrieval-Key | JanSetu officer service only |

The two proposed settings are `GRIEVANCE_AI_HISTORICAL_SYNC_KEY` and `GRIEVANCE_AI_HISTORICAL_RETRIEVAL_KEY`. Use distinct server-side scopes isolated from every existing key. Require one correct header, constant-time comparison, fail closed for absent configuration, wrong, reused or duplicate keys. Limit network access to the backend node. No public route, browser or direct staff requests to AI. Service credentials authenticate JanSetu and confer no staff role.

**Synchronization.** JanSetu verifies administrator session, CSRF and release authority before approving a snapshot, replacement or delivery job. Bind approval to the manifest and record the audit locally. The worker may retry within that scope and must automatically withdraw revoked records under the standing privacy mandate. No officer-initiated sync. An ordinary local import grants no remote authority.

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

Verify the entire response schema, echoes, length, positions, IDs, versions and reason combinations before advancing any delivery entry. A malformed or missing 200 receipt leaves the entire batch uncertain. Reconcile valid references and replay with stable event IDs and fresh correlation. Never infer success from status code alone.

## 4. Confirm actual indexing and deletion

**New proposal requiring approval.** POST /api/historical/reconcile is read-only. Send 1–50 exact references, 1 MiB maximum. The entire checks array must be valid. Unknown release returns 409. Unknown reference in an authorized release is an observation, not an error. The following request checks the accepted siblings above.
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
| superseded | Exact accepted event exists but a newer version owns the document. Follow that event. Never count this as deletion. |
| unknown | No exact accepted tuple. Check the local ledger and replay the original authorized event if still eligible. Never infer absence of the vector. |

Accepted is a receipt, queued is the initial work state. Processing may finish before the first poll. Serialize mutations per document, recheck version before writes and after read-back, and suppress superseded or withdrawn versions immediately. A crash after a vector mutation is recovered by idempotent retry and read-back. Poll after 2, 4, 8 seconds then every 30 seconds while unresolved. Persist unresolved references across restarts and escalate after 15 minutes. Timeouts, duplicate receipts and absence from search results never prove completion.

## 5. Versioning, first sync and release replacement

1. **Pin and stage.** Bind release label, approved file SHA-256, category master revision, membership and both template manifests. Never reuse a label for different content. Keep ordinary import insert-only. The existing single primary key cannot represent two snapshots. Separate staged membership, delivery ledger, version counters and tombstones are proposed backend capabilities requiring approval.
2. **Initial sync.** Build one approved member per eligible GRV- plus five digits. Compare duplicate source IDs and quarantine divergent content. Persist a stable UUIDv4 event, canonical payload, release, version 1 and delivery state before transmission. Send ordered chunks and confirm every current member indexed before enabling lookup. Use the approved manifest count, never a hardcoded 672.
3. **Replay.** Scope deduplication to (source, dataset_version, event_id). Compare all parsed record properties including operation by exact value, ignoring key order and JSON whitespace. Exclude request correlation and batch position. Check receipts before version ordering. Changed content under a used event ID is a conflict. Increment per (source, release, grievance_id) across operations. Positive integers through 9007199254740991, gaps allowed, no resets within a release.
4. **Updates and withdrawal.** Approve changed rows explicitly. For an allowed correction in the same release issue a higher-version full projection with a new event ID. Changing a pinned file or manifest requires a new release. Local-only evidence changes require fresh local interpretation. For removal, invalid routing or restriction, suppress locally immediately and send a higher-version ID-only delete to every affected namespace, including uncertain deliveries. Accept a tombstone for an unseen ID. Remove staged text, block retrieval immediately and retain the high-water mark. Only a newly approved higher version can restore an eligible active member. A rejected upsert never withdraws an old vector.
5. **Replacement.** Diff staged and active snapshots by ID and approved content, including reused, changed, removed and restricted IDs. Resolve conflicts explicitly. Freeze ordinary writes at a recorded outbox watermark, drain deltas and continue privacy withdrawals. Sync all approved new-release members in their own namespace starting at 1. Stage-only releases allow admin sync and reconciliation but no lookup. Reconcile until all expected current members are indexed.
6. **Cutover barrier.** Pause remote lookups, fence old upserts and drain in-flight work. Withdraw every previously sent old-release ID, including reused IDs, with a higher version in the old namespace. Require exact deleted confirmation for all withdrawals and no outstanding or failed writes. Recheck staged privacy changes and manifest membership. Activate the matching local PostgreSQL snapshot and release pointer in one backend transaction. Select that same AI release under coordinated operator control, verify agreement and only then resume. Never serve mixed releases. This is a coordinated pause, not a distributed atomic commit.
7. **Recovery.** Resume from the persisted release phase, outbox, high-water marks and receipts. Reconcile uncertain work before resending. Never replay newly restricted payloads. During failure keep remote lookup disabled and eligible local workflows available. Retired releases permit reconciliation only, with retained deletion evidence and replay protection. Do not restore an old snapshot automatically. Rebuild a withdrawn release only through a newly approved deployment.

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

## 7. Six local classifications only

AI supplies no classification. A validated hit selects the current local row. Use its existing JanSetu classification and local evidence. This mapping follows the backend review, pending direct source verification. Reject AI markers on open records and absent or invalid action text on final records at intake. These are intake rejections, never new classifications.

| Precedence | JanSetu value | Officer interpretation |
|---|---|---|
| 1. Submitted | submitted | Similar issue only, no action |
| 2. In Progress | ongoing | Documented progress only |
| 3. Not satisfied, including AI | unsuccessful | Warning takes precedence. Preserve AI badge. |
| 4. Other AI actor or auto-close marker | ai_demo | Unconfirmed. Preserve partial-feedback caution. |
| 5. Partial, absent feedback or insufficient evidence on otherwise valid non-AI rows | caution | Distinguish partial from unknown in existing feedback. |
| 6. Satisfied human final case with adequate action | strong | Synthetic reference only. No assumption of success. |

Always label “Synthetic demonstration · Not independently verified”. Preserve separate AI labeling even on unsuccessful cases. The ten reported strong cases need action review. Scheduling, “check recorded” or “maintenance action recorded” alone cannot demonstrate completed work. Pending a backend decision retain the stored value without claiming successful work. No seventh type, extra AI field, official advice, copied remedy or automatic closure.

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

Propose independent 5 s connect, 15 s sync/reconciliation read and 60 s retrieval read. Retry delivery and status transport failures, 429 and 503 after 2/4/8 s plus jitter. Persist unresolved work after exhaustion. Correct other errors before retry. Do not block officer responses. No network calls until approval.
