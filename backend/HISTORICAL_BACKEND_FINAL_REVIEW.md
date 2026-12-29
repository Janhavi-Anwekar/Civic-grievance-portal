# JanSetu × GrievanceAI — final backend contract review

**APPROVED FOR IMPLEMENTATION.** The corrected Draft v0.3 is ready for implementation. The prior recovery and classification disagreements are resolved at the contract level. This decision covers the design. Live activation, operational parameters, credentials and persistence changes require separate authorization.

## Exact handoff reviewed

Only the following contract artifacts from `backend/historical_contract_handoff/` were used. All three independently calculated SHA-256 values matched the supplied fingerprints.

| Artifact | SHA-256 |
|---|---|
| `HISTORICAL_FINAL_PROPOSAL_v0.3.md` | `9520B6EE1B8B493E2BA840A08E83ECAA2CB0FD467B922E7A5C5FDEA625A9EEFF` |
| `HISTORICAL_FINAL_PROPOSAL_v0.3.openapi.json` | `BA83954510F5F1E0B930B815C5893C7E92C6EC5A58B1C76247EE735CCDA5747A` |
| `HISTORICAL_RECONCILIATION_REPORT.md` | `E59D03BEC2AFCEAD6F19DFB856B6DC40E44431106665C6CD1C3F3DE89472FA9A` |

Compared with both prior backend approval reviews, especially `HISTORICAL_BACKEND_APPROVAL_REVIEW_v2.md`, the classification reference, current source, reviewed dataset and live synthetic table. The amended OpenAPI components match the previously reviewed components. All three operation descriptions now carry additional guidance. The two new local extensions describe recovery and classifier behavior without changing wire fields.

## Decisions by requirement

| Requirement | Verdict | Evidence and interpretation |
|---|---|---|
| Batch validation and partial rejection | **APPROVED** | §3 and OpenAPI distinguish permissive `SyncRequest` from strict `SenderBatch` and per-item `ValidRecord`. Enforce 1–50 items and 1 MiB. Strict parse failures reject the body. Invalid rows receive ordered rejections while valid siblings commit atomically. A malformed 200 leaves delivery uncertain. Reconcile individually before replay. |
| Indexing and deletion confirmation | **APPROVED** | §4 and `ReconcileResponse` distinguish acceptance from actual completion. Only the current upsert can be indexed after versioned read-back. Only the current delete can be deleted after prior writers drain, absence is confirmed and a durable tombstone remains. Recheck tuple ordering and correlation in application code. |
| Lost deletes and tombstones | **APPROVED** | §4 explicitly replays the original four-field delete from an ID-only journal with a fresh request ID, even for a missing, removed or restricted source. Maintain suppression. Follow a successor, fence a conflicting upsert and issue a higher delete when necessary. Missing successors and 409 require investigation. Unknown and superseded never prove deletion. |
| Uncertain upserts and revocation | **APPROVED** | §§1, 4 require current authorization, release phase and eligibility on replay. A newly restricted upsert is fenced and superseded by a delete above every issued version. Its text must never be resent. Mandatory withdrawals survive ordinary grant expiration and retry exhaustion. |
| Failed indexing, retry ownership and escalation | **APPROVED** | §4 assigns accepted-work retry, lease recovery and persisted attempts to GrievanceAI under the original identity. JanSetu polls after 2, 4 and 8 seconds, then every 30 seconds and escalates after 15 minutes. Duplicate receipt triggers no work. Failed withdrawals block cutover. |
| Operator requeue authority | **APPROVED** | §4 permits an authorized AI operator to requeue the exact accepted job locally after remediation, audit and fresh checks of version, phase, grant and policy. No officer, browser or new public requeue operation. Barred upserts remain forbidden. Numeric budgets are deployment parameters below. |
| Duplicate identity and canonical fingerprint | **APPROVED** | §5 reserves only committed acceptances under source, release and event UUID. Strict validation precedes fingerprint comparison, then version ordering. The digest covers all record fields including operation in compact, sorted, literal-Unicode UTF-8 JSON with decimal integers. Envelope, attempt ID and position are excluded. Identical replay is duplicate, changed content conflicts, and a new event with a non-advancing version is stale. Preserve fingerprints, deletion receipts and high-water marks through purging and retirement. |
| Initial sync and updates | **APPROVED** | §5 pins reviewed membership, immutable content and template manifests. Quarantine conflicting duplicates. Persist version 1 before dispatch and require full manifest reconciliation. Versions advance above all issued versions, including uncertain ones. Changes to approved content or manifest require a new release. The live count is not a protocol constant. |
| Interrupted replacement, fencing and recovery | **APPROVED** | §5 and `x-historical-recovery` specify staged, active, draining and retired phases. Persist draining before acknowledgment. Reject even higher old upserts before duplicate handling, while processing valid deletes. Withdraw reused and uncertain IDs. Require exact deletion and indexing barriers, recheck privacy, switch local content and pointer atomically, then confirm both durable pointers, digest and audit evidence. Resume the first incomplete step with reads paused on disagreement. No counter reset or automatic rollback. |
| Classification and evidence | **APPROVED** | §7, the OpenAPI local extension, the reference and actual importer agree on all six branches, including strong fifth and the unconditional caution fallback sixth. The independent replay and evidence checks appear below. |
| Administrator and officer authorization | **APPROVED** | §1 preserves local admin reads and separates CSRF-protected import from audited, expiring manifest-specific approval. Remote evaluation requires an active assigned officer, matching department ID and slug, eligible open case, valid routing and no pending transfer. Repeat checks after waiting. Skip admin views, unassigned cases and submission prefetch. |
| Service authentication and privacy | **APPROVED** | OpenAPI binds POST `/api/historical/sync` and read-only POST `/api/historical/reconcile` to `X-Historical-Sync-Key`, and POST `/api/historical/retrieve` to `X-Historical-Retrieval-Key`. §1 requires distinct server-only scopes. §2 permits approved templates and minimal metadata only. Keep the dedicated collection, no verified-RAG fallback, no raw complaint text, actions, staff identity or location. |
| Officer Dashboard and ranking | **APPROVED** | §6 keeps the local Jaccard top five, deduplication, tie-breaks, `method=local`, ready/excluded status and existing items. Remote results are candidate IDs, versions and finite cosine scores only. Enforce the requested 1–5 limit, score range 0.60–1, order, uniqueness and live local eligibility. Do not blend scores, claim success or close a case. |

## Independent classification check

A repeatable-read, read-only PostgreSQL transaction on `jansetu_db`, revision `0011_demo_history`, compared the pinned file through `validate()` and the current category and department masters with the stored demo rows. The accepted ID sets were identical. **672 of 672 rows matched all compared import fields, with zero discrepancies.** Replaying the original `classify()` over the stored inputs gave the following results. All 15 classifier examples in the corrected reconciliation report also passed independently.

| Priority | Label | First matching condition | Stored | Replayed |
|---|---|---|---:|---:|
| 1 | `submitted` | Submitted | 63 | 63 |
| 2 | `ongoing` | In Progress | 174 | 174 |
| 3 | `unsuccessful` | Not satisfied, including AI cases | 113 | 113 |
| 4 | `ai_demo` | Auto-close true or AI_SYSTEM_DEMO actor | 63 | 63 |
| 5 | `strong` | HUMAN_OFFICER, Satisfied and a matching action keyword | 10 | 10 |
| 6 | `caution` | Every remaining valid row | 249 | 249 |
| | **Total** | | **672** | **672** |

The handoff reproduces `services/demo_import.py:37–51` verbatim. The OpenAPI extension matches the original return order and case-insensitive whole-word expression. Intake still excludes invalid final actions and AI-marked open records. The expression does not detect negation. No new success criterion, completion test or seventh classification was introduced.

### Individual strong-reference audit

Every ID, final status and matched phrase below was checked against the actual row and the corrected report. All ten have HUMAN_OFFICER, auto-close false and Satisfied feedback.

| Historical ID | Category | Status | Evidence |
|---|---|---|---|
| GRV-00028 | C005 | Resolved | A |
| GRV-00033 | C002 | Resolved | B |
| GRV-00135 | C002 | Closed | B |
| GRV-00160 | C001 | Closed | B |
| GRV-00183 | C002 | Closed | B |
| GRV-00374 | C001 | Closed | B |
| GRV-00385 | C005 | Closed | A |
| GRV-00446 | C005 | Closed | A |
| GRV-00630 | C004 | Closed | A |
| GRV-00757 | C002 | Resolved | B |

- **A, four rows.** A leakage or pressure check was recorded. The matched phrase was `check recorded`.
- **B, six rows.** An inspection was scheduled and a road maintenance action recorded. The matched phrase was `maintenance action recorded`. Scheduling alone does not trigger the rule.

All ten qualify as synthetic keyword references. **None of these descriptions establishes that the underlying problem was fixed.** Preserve the synthetic disclaimer, AI badge and feedback warnings. Any stricter evidence policy requires separate review and a reclassification decision.

## Implementation and activation boundaries

JanSetu's existing `api/demo_history.py`, `services/demo_history.py`, `services/rag_retrieval.py:query_for` and `DemoHistoryPanel.tsx` support the required local behavior. The current single-ID model and insert-only importer cannot implement release replacement alone. Build separate historical snapshot, delivery, version and recovery storage under an authorized implementation task. Preserve the five local APIs and the verified-resolution worker, data and credentials.

**Joint decisions before live activation.** Pin actual release membership, template manifests and master revision. Name authorized operators and agree on audit evidence, grant lifetimes, worker attempt and elapsed-time caps, manual requeue limits and budget resets. The §8 transport retries do not define worker budgets. Confirm polling capacity, deadlines and the release-switch runbook. Treat these as required configuration and deployment gates. Do not enable unbounded retries. Calibrate the cosine threshold and overlap criteria before remote ranking affects officer results.

Before deployment, test loss of a delete for an unseen or restricted ID, delayed writes after fencing, concurrent replay and conflicts, retry exhaustion, unauthorized requeue, crash recovery around each pointer change, revoked access during retrieval and cross-collection isolation. This review did not exercise live AI endpoints or fault recovery. No code, database records, migrations, credentials or verified RAG behavior were changed.

## Overall verdict

APPROVED FOR IMPLEMENTATION
