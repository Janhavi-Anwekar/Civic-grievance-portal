# Historical contract reconciliation | Draft 0.3

**Amended Draft 0.3 · Backend verdict on reviewed draft: NOT APPROVED.** The backend approved three design areas. The two amendments below require renewed review. No implementation, migration, database operation, credential generation or deployment.

[Contract](HISTORICAL_FINAL_PROPOSAL_v0.3.md) · [OpenAPI](HISTORICAL_FINAL_PROPOSAL_v0.3.openapi.json)

## Review disposition

| Area | Backend review | Current disposition |
|---|---|---|
| 1. Batch validation | Approved | Preserved permissive receiver and strict per-item validation, ordered receipts and atomic valid siblings. Resolve malformed receipts per event. |
| 2. Confirmation | Approved | Same read-only reconciliation scope, tuples, states and polling. Recovery clarified below. |
| 3. Versioning and recovery | Changes required | §§4–5 amended. Review decisions below remain pending. |
| 4. Classification | Changes required | Exact source priority and keyword evidence reverified below. No local behavior change. |
| 5. Authorization | Approved | Existing admin, assigned-officer, post-wait and service boundaries preserved. Clarified grant expiry and privacy mandate. |

OpenAPI paths, methods, headers, schemas, response codes and examples are unchanged. Only sync and reconciliation descriptions and non-wire recovery and local-classification extensions changed. No credentials or verified-resolution routes are involved.

## Recovery amendments awaiting sign-off

1. **Lost delete.** Unknown current withdrawals replay from the retained ID-only journal even for absent or restricted rows. Uncertain upserts that lose eligibility are fenced and superseded by a higher delete. A missing successor is blocking drift.
2. **Accepted failures.** AI owns retryable work and lease recovery. JanSetu polls and escalates. Exhausted or permanent failures require audited local remediation and requeue of still-authorized work. A duplicate never initiates a retry. Suppression and the cutover barrier remain in force.
3. **Replay identity.** Strict item validation precedes accepted-event fingerprint comparison, which precedes new version checks. Only accepted IDs reserve identity. Preserve the canonical record digest, version high-water mark and deletion receipts after text purge.
4. **Interrupted replacement.** Stage immutable evidence and membership, persist the watermark, fence even higher old upserts in draining, allow withdrawals, and require physical deletion read-back. Verify both durable pointers and manifest evidence before resuming. Retired releases allow reconciliation only.

## Reconciliation of classification evidence

The review flags an inversion. The actual incoming handoff Markdown, its embedded source and the OpenAPI local extension already put strong fifth and caution sixth. The amended documents preserve this exact order and remove any ambiguity over what counts as evidence. The backend confirms the supplied function matches services/demo_import.py lines 37–51. No new completion predicate or seventh value is proposed.

I ran the supplied function in memory on the synthetic Downloads copy after trimming, parsing auto flags and applying the documented privacy and routing exclusions against the local category master. Of 800 rows, 127 were privacy-excluded and one additional routing mismatch was excluded. This reproduced the backend review totals. This was a classifier replay, not a full importer validation or a PostgreSQL query.

| Priority | Value | Count |
|---|---|---:|
| 1 | submitted | 63 |
| 2 | ongoing | 174 |
| 3 | unsuccessful | 113 |
| 4 | ai_demo | 63 |
| 5 | strong | 10 |
| 6 | caution | 249 |

### Evidence for all ten strong references

All ten have HUMAN_OFFICER, auto false and Satisfied feedback. The first four branches do not match. The original case-insensitive whole-word search then matches one of two phrases. The synthetic ID and phrase audit below is review evidence only and must never be added to the AI wire response.

| Historical ID | Status | Exact matched phrase | Synthetic action context |
|---|---|---|---|
| GRV-00028 | Resolved | check recorded | Leakage/pressure check recorded |
| GRV-00033 | Resolved | maintenance action recorded | Inspection scheduled, road maintenance action recorded |
| GRV-00135 | Closed | maintenance action recorded | Inspection scheduled, road maintenance action recorded |
| GRV-00160 | Closed | maintenance action recorded | Inspection scheduled, road maintenance action recorded |
| GRV-00183 | Closed | maintenance action recorded | Inspection scheduled, road maintenance action recorded |
| GRV-00374 | Closed | maintenance action recorded | Inspection scheduled, road maintenance action recorded |
| GRV-00385 | Closed | check recorded | Leakage/pressure check recorded |
| GRV-00446 | Closed | check recorded | Leakage/pressure check recorded |
| GRV-00630 | Closed | check recorded | Leakage/pressure check recorded |
| GRV-00757 | Resolved | maintenance action recorded | Inspection scheduled, road maintenance action recorded |

Six rows match the recorded maintenance phrase and four match a recorded check. Scheduling alone is not the match. The regex also matches “not repaired yet”. Strong is a synthetic keyword signal only. It certifies neither completed work nor a successful resolution. The original logic is preserved. A future stricter policy would require separate approval, tests and a reclassification decision.

## Outstanding decisions

- Obtain bilateral sign-off on the amended replay, unknown withdrawal, operator requeue, durable fencing and pointer-verification rules, plus exact classification wording. The earlier approval of areas 1, 2 and 5 is design-only.
- Agree on actual manifests and approved revisions, operator authority and audit process, grant lifetime, retry caps, polling load, transport deadlines and deployment controls. No persistence changes have been authorized.
- Calibrate the cosine floor and agree on overlap criteria before remote candidates influence the local dashboard. Retain independent synthetic labeling, existing AI badge, feedback and privacy gates. No automatic closure.
- The backend review confirms the earlier alternate v0.2 schema copy matched its baseline. Use the new hashes below to identify this amendment under unchanged filenames.

## Classification checks · 15/15 passed

Tests exercised the transferred function directly. Some inputs deliberately isolate branch precedence and do not assert that the complete importer would admit the row. Blank strings below are shown as (empty).

| Status | Actor | Auto | Feedback | Action | Expected and observed |
|---|---|---|---|---|---|
| Submitted | NOT_RESOLVED | False | Not satisfied | (empty) | submitted |
| In Progress | NOT_RESOLVED | False | Not satisfied | Inspection scheduled | ongoing |
| Closed | AI_SYSTEM_DEMO | True | Not satisfied | Road surface repaired | unsuccessful |
| Resolved | HUMAN_OFFICER | False | Not satisfied | Road surface repaired | unsuccessful |
| Closed | AI_SYSTEM_DEMO | False | Partially satisfied | Road surface repaired | ai_demo |
| Resolved | HUMAN_OFFICER | True | Satisfied | Road surface repaired | ai_demo |
| Resolved | HUMAN_OFFICER | False | Satisfied | Road surface REPAIRED | strong |
| Closed | HUMAN_OFFICER | False | Satisfied | Inspection scheduled and maintenance action recorded | strong |
| Closed | HUMAN_OFFICER | False | Satisfied | Pressure check recorded | strong |
| Closed | HUMAN_OFFICER | False | Satisfied | Road not repaired yet | strong |
| Closed | HUMAN_OFFICER | False | Satisfied | Inspection task scheduled | caution |
| Closed | HUMAN_OFFICER | False | Satisfied | Surface remains unrepaired | caution |
| Resolved | HUMAN_OFFICER | False | Partially satisfied | Road surface repaired | caution |
| Resolved | HUMAN_OFFICER | False | (empty) | Road surface repaired | caution |
| Resolved | HUMAN_OFFICER | False | No feedback received | Road surface repaired | caution |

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
| HISTORICAL_BACKEND_APPROVAL_REVIEW.md | 2e5e92c5a9c1f278e23cf743c652f0208da10c31a1d5de20e4d1bbea68387184 |
| HISTORICAL_CLASSIFICATION_REFERENCE.md | 86308222812452c3890c717a25cbc67b58c7985f863c05ee245c4146e704f961 |
| mock_grievance_history.csv | 9905f710bdf8033cd9f88d14a93566f937c3b04da63ac8d9c04b1aa97c9f1d67 |
| grievance_category_master.csv | 1d80dc4372352584c1af105edfabfc373d2277e8b38abf42e8211f18f7cc878b |
| HISTORICAL_FINAL_PROPOSAL_v0.3.md | 9520b6ee1b8b493e2ba840a08e83ecaa2cb0fd467b922e7a5c5fdea625a9eeff |
| HISTORICAL_FINAL_PROPOSAL_v0.3.openapi.json | ba83954510f5f1e0b930b815c5893c7e92c6ec5a58b1c76247ee735ccda5747a |
