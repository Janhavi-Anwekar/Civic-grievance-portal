# Historical contract reconciliation | Draft 0.3

**Proposed resolution of five review findings. No backend sign-off or implementation.**

[Contract](HISTORICAL_FINAL_PROPOSAL_v0.3.md) · [OpenAPI](HISTORICAL_FINAL_PROPOSAL_v0.3.openapi.json)

## Decision register

| Review finding | Change from 0.2 | Remaining decision |
|---|---|---|
| Whole-batch rejection | §3 separates the permissive array envelope from strict per-row ValidRecord and producer SenderBatch. Duplicate keys anywhere fail parsing. Every valid envelope gets positional receipts on successful commit. | Confirm framework validators preserve malformed elements and reject duplicate keys before object construction. |
| Index and removal confirmation | §4 adds proposed read-only POST /api/historical/reconcile under the admin sync scope. Accepted and duplicate are receipts. Only indexed or deleted after exact read-back prove completion. | Approve a third route, sync-key read privilege, polling budget and cutover barrier. |
| Release and replay ownership | §5 preserves ordinary insert-only reimports. Separate staged membership, version ledger, outbox, release fencing, withdrawal confirmations and atomic local activation address changed and removed IDs. | Approve future backend persistence and release procedures. No migration is authorized. |
| Classification | §7 removes seven draft labels. AI returns only candidate references. Local precedence preserves negative feedback above AI markers. Open AI and invalid final actions are rejected at intake. | Verify the actual source revision and resolve action-evidence semantics before equivalence is claimed. |
| Authorization | §1 separates admin-authorized delivery, local admin reads, assigned-officer evaluation and service authentication. Repeat access and eligibility checks after waiting. | Confirm existing guards, role handling, department transfer behavior and privacy withdrawal authority. |

## Evidence and limitations

Read the four requested inputs listed below. The GrievanceAI handoff copies of the 0.2 proposal and specification match the original generated deliverables byte for byte. The backend reports reviewing an alternate filename ending in (1).json. That exact reviewed copy was unavailable for byte comparison. Compare its digest to the baseline below before asserting identity.

The separate backend checkout and services/demo_import.py were unavailable. No independent inspection of classify, api/demo_history.py, models/demo_history.py, the database constraint or DemoHistoryPanel.tsx was possible. The mapping uses the backend review’s implementation findings. No live counts or database contents were independently checked here. Request the pinned source or a backend test attestation before signing off.

The review reports 672 imported rows from 800, 127 privacy exclusions, one additional routing rejection, 25 routing pairs, 51 sanitized historical problems and 25 lookup templates. These are reconciliation references, not hardcoded thresholds. Confirm both template manifests and the pinned digest. The backend’s earlier illustrative minimal JSON is superseded for review by the versioned envelopes.

**Classification checks for JanSetu.** Compare exact local values submitted, ongoing, unsuccessful, ai_demo, caution and strong. Of 93 reported AI-flagged rows, 30 negative cases should remain unsuccessful with an AI badge, and 28 partial cases should remain ai_demo with feedback caution. Review all ten strong cases, six reportedly mentioning scheduling. Decide whether to approve a local action list or stricter evidence rule. The display currently has no dedicated partial-warning field. This draft does not add one.

## Validation record

The saved OpenAPI 3.1 JSON was parsed again. Python jsonschema Draft202012Validator checked all component schemas and validated each embedded example against its operation’s referenced schema. All 36 examples passed. All seven Markdown JSON blocks match examples in the specification. These are structural checks, not full OpenAPI tooling certification, authentication tests or endpoint execution.

| Operation | Direction or HTTP | Example names | Result |
|---|---|---|---|
| sync | request | single, batch, mixed | 3 passed |
| sync | 200 | single, batch, replayAndStale, mixed | 4 passed |
| sync | 400 | example | 1 passed |
| sync | 401 | example | 1 passed |
| sync | 409 | example | 1 passed |
| sync | 413 | example | 1 passed |
| sync | 415 | example | 1 passed |
| sync | 429 | example | 1 passed |
| sync | 503 | example | 1 passed |
| retrieve | request | lookup | 1 passed |
| retrieve | 200 | match, empty | 2 passed |
| retrieve | 400 | example | 1 passed |
| retrieve | 401 | example | 1 passed |
| retrieve | 409 | example | 1 passed |
| retrieve | 413 | example | 1 passed |
| retrieve | 415 | example | 1 passed |
| retrieve | 429 | example | 1 passed |
| retrieve | 503 | example | 1 passed |
| reconcile | request | check | 1 passed |
| reconcile | 200 | complete, waiting, failure, unconfirmed | 4 passed |
| reconcile | 400 | example | 1 passed |
| reconcile | 401 | example | 1 passed |
| reconcile | 409 | example | 1 passed |
| reconcile | 413 | example | 1 passed |
| reconcile | 415 | example | 1 passed |
| reconcile | 429 | example | 1 passed |
| reconcile | 503 | example | 1 passed |

### Additional assertions executed

- Both single and batch producer examples passed SenderBatch. The mixed example passed SyncRequest and failed SenderBatch as intended. ValidRecord returned true, false, true in order. The example receipts were accepted, rejected, accepted. The bad version alone was null and the valid IDs remained. This was a schema and fixture check only.
- Empty and 51-item arrays, a wrong source and an injected collection selector failed envelope validation. An array containing null, number, object, string and array passed the envelope. Each element failed individual validation. A delete with problem text and a boolean version also failed.
- All four reconciliation response examples preserved ordered reference tuples. An upsert reported deleted and a delete reported indexed both failed schema validation.

**Still to exercise after authorization.** Duplicate-key parsing, malformed 200 handling, timeouts, concurrent retries, actual durable indexing and physical deletion, changed privacy during processing, crash recovery, reused IDs across release replacement, access changes during remote waits, wrong-source rejection, score calibration, template ties and cross-collection isolation need implementation tests. No endpoint was called and no credentials, source code or databases were changed.

## File identity · SHA-256

| File | SHA-256 |
|---|---|
| HISTORICAL_BACKEND_REVIEW.md | a9827f2e09d5e95fb762f086a7b737e895caed1e80b7033a5d599e5fee7c3051 |
| HISTORICAL_FINAL_PROPOSAL.md | f0c4008b2d4bb2a2412324af00774026aa173623696d3f0ce053d01908777a80 |
| HISTORICAL_FINAL_PROPOSAL.openapi.json | c296309d7cf31f2d76ed5badfe2d9a6e96c57c6bb7e986f22e7b72cb65c5d471 |
| DEMO_HISTORY.md | c5fffa5bfcce7f0c339eca8a3d2d818eb40a79782bc4107e1b9c12b5d7f2619d |
| HISTORICAL_FINAL_PROPOSAL_v0.3.md | 24e481dda6bd8230c20fe7bb5b1e21e7ca0882b6e4b4a7f7cd92d7a6c39f217d |
| HISTORICAL_FINAL_PROPOSAL_v0.3.openapi.json | ccebe50c7a8eecca273ee17e07ba1a67784ce1c75200facb3815abca28df2228 |
