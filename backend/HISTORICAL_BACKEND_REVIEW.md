# JanSetu historical recommendation API — backend review

**B. CHANGES REQUIRED · Draft 0.2 · No final agreement**

The ID-only, versioned exchange fits the existing separation of synthetic history from verified resolutions. Before acceptance, resolve the mixed-batch validation rule, define how to confirm index and deletion completion, specify release replacement for existing IDs, and reconcile the classification and authorization rules with JanSetu. The proposed AI endpoints were neither assumed available nor called.

## Evidence and scope

Reviewed `HISTORICAL_CONTRACT_COMPARISON.md`, `HISTORICAL_FINAL_PROPOSAL.md`, `DEMO_HISTORY.md` and the available `HISTORICAL_FINAL_PROPOSAL.openapi (1).json` (OpenAPI 3.1.0, version `0.2.0-draft`). The exact filename linked by the Markdown documents, `HISTORICAL_FINAL_PROPOSAL.openapi.json`, was absent. Confirm the reviewed copy is canonical and fix the links when publishing. The comparison's v0.1 descriptions are background only. The local Markdown's examples predate the required release, correlation, event and version metadata.

Checked the registered routes, session and CSRF guards, import validator, SQLAlchemy model, ranking service, current-case privacy gate, dashboard and verified RAG client/worker. A targeted in-memory check of the schema keywords used by the examples passed for all 22 embedded OpenAPI examples, including error responses. All nine proposal JSON examples matched OpenAPI examples. This was a structural check, not a live interoperability test or full OpenAPI certification.

The bundled file matches the pinned SHA-256 in `services/demo_import.py`. A read-only PostgreSQL comparison matched all 672 stored rows to the validated import fields. Of 800 inputs, 127 were privacy-excluded and one further row failed department validation. Both department errors are accounted for, including the privacy-excluded row. There are 25 routing pairs, 51 distinct sanitized historical problems and 25 fixed lookup templates. No stored broad locality or taluka string remained in the corresponding sanitized problem. This check alone cannot certify arbitrary text as safe.

## Corrections required before agreement

### 1. Define one mixed-batch validation policy

Proposal §3 requires a receipt for each invalid record in a valid envelope. OpenAPI `SyncRequest.records.items.oneOf` rejects the whole request when a single record is malformed. An automatic request validator could return 400 or 422 before the receipt handler runs.

**Correction.** Document two validation stages in OpenAPI. Validate envelope keys, release, correlation, body size and array bounds first. Define a separate strict valid-record schema for senders and per-record server validation. Allow individual malformed elements through the envelope validator. Specify precedence for structural JSON errors such as duplicate keys, which should fail the whole body. Preserve one receipt per input position, including nulls only for invalid identifiers or versions. Echo only validated fields. Test one valid upsert, one malformed row and one delete together.

### 2. Distinguish accepted, indexed and removed

Proposal §§2–3 require confirmed removal before release cutover. A 200 with `accepted` establishes durable staging. A replay returning `duplicate` establishes prior receipt. Neither establishes that an embedding or physical deletion completed. A missing top-five hit cannot prove removal. No completion mechanism is defined in the two-route draft.

**Correction.** Agree on a read-only, authenticated reconciliation mechanism or an operator-issued completion report. Identify source, release, grievance ID, document version and operation, with indexed, removed, pending and failed outcomes. Define failure recovery and a cutover barrier for all withdrawals. Immediate tombstone suppression must hold during delayed writes. Do not infer indexing from a successful HTTP status.

### 3. Define release changes and duplicate ownership

`models/demo_history.py` and revision `0011_demo_history` use one primary key, `grievance_id`. `services/demo_import.py` pins the file digest and ignores existing IDs on conflict. It counts duplicates without comparing changed content or storing a conflict ledger. Reimporting a new release can retain older content for a reused ID and leave removed IDs locally visible. There is no historical delivery ledger, release membership, durable event ID, version counter or tombstone in this model.

**Correction.** Keep ordinary reimport insert-only. Specify a separately approved release replacement procedure with staged membership, content comparison, withdrawal of removed or restricted IDs, explicit approval for changed IDs, and atomic activation of the matching local snapshot. Pin the release label, file digest, master revision and template manifests together. Keep per-release versions and durable event records separate from genuine RAG. Define UUID replay scope as source + release + event ID. Compare the canonical operation and record, excluding the fresh request ID. Retain version high-water marks and deletion receipts through retries and release retirement. No new route or table is authorized by this review.

### 4. Align recommendation terminology and precedence

The proposal's seven interpretation types differ from the six values enforced by `api/demo_history.py`, the database check constraint, `services/demo_import.py:classify` and `src/components/DemoHistoryPanel.tsx`. They do not belong in the AI response. Treat the proposed names as explanatory labels and preserve these local API values.

| Evidence | Local classification | Required interpretation |
|---|---|---|
| Submitted | `submitted` | Similar issue only, no action |
| In Progress | `ongoing` | Display documented progress only |
| Not satisfied, including AI | `unsuccessful` | Warning takes precedence. Retain separate AI label |
| Other AI marker | `ai_demo` | Unconfirmed. Preserve partial-feedback caution |
| Partial, missing feedback or insufficient evidence | `caution` | Use feedback to distinguish partial and unknown |
| Satisfied human final case with adequate action | `strong` | Synthetic reference only |

The difference affects actual rows. Of 93 AI-flagged records, 30 are `unsuccessful` and 28 have partial feedback under `ai_demo`. The dashboard shows feedback and the AI badge. It has no separate partial-warning field. Keep negative warnings and add a local partial caution if required. The importer rejects AI markers on open cases and rejects missing or invalid final resolution text. Clarify that open AI rows and final records with absent actions are rejected at intake unless a later policy explicitly accepts them.

The proposal requires a completed intervention. The local keyword rule also accepts “check recorded” and “maintenance action recorded”. Six of ten strong examples mention scheduling. Agree on a reviewed action list or a stricter completed-work rule and review these ten before claiming equivalent semantics. A scheduled task alone cannot demonstrate success. No classification may close a current complaint.

### 5. Clarify who can trigger remote retrieval

`api/demo_history.py` allows admins and officers to read. `services/demo_history.py:recommendations` restricts officers to their own assigned cases and matching departments. Administrators can use local recommendations without an assignment. Proposal §4 requires an assigned authorized officer before an outbound call.

**Correction.** Preserve admin local access. Restrict remote evaluation to assigned officers on eligible open cases. Explicitly skip remote calls for admin-only views, unassigned cases and submission-time prefetch. Recheck authorization and current eligibility after the remote wait. The service key authenticates JanSetu. Staff IDs, sessions, role claims and complaint IDs stay local.

## Compatible elements and implementation notes

| Area | Verified behavior and proposed boundary |
|---|---|
| Local routes | Under `/api/staff/demo-history`, bodyless POST `/import` requires admin session and CSRF. GET `/stats`, `/search`, `/{grievance_id}` and `/cases/{cid}/recommendations` use staff sessions and visibility checks. Keep all five unchanged. |
| Remote methods and access | The consolidated Markdown and OpenAPI agree on POST `/api/historical/sync` with `X-Historical-Sync-Key` and POST `/api/historical/retrieve` with `X-Historical-Retrieval-Key`. Proposed variables are `GRIEVANCE_AI_HISTORICAL_SYNC_KEY` and `GRIEVANCE_AI_HISTORICAL_RETRIEVAL_KEY`. These dedicated scopes are future configuration. Keep keys distinct from each other and all existing keys. Fail closed on missing, wrong, duplicate or reused credentials. No browser calls or verified-RAG fallback. |
| Projection | Map `data_origin` to `source=SYNTHETIC_DEMO`. Use `grievance_id`, `category_id`, `department_id` and an exact allowlisted historical `sanitized_problem` as `problem`. On lookup, use `query_for(...).sanitized_problem` from the fixed category template. Map its `responsible_department_id` to `department_id`. Never serialize the entire existing Query object, ORM row or dashboard item. |
| Privacy | Apply source, row flags, master flags, routing and department-name checks before each upsert and local display. Current-case checks also require a supported template, matching classification, no pending transfer, eligible status and the existing `auto_resolution_allowed` gate. This flag grants no verification or closure authority. Keep raw text, local tokens, geographic data, IDs of current complaints, notes, feedback, actions, dates and identity data local. Pin exact approved strings per route for both template sets. Location substitution alone is insufficient. Permit ID-only withdrawal even when an upsert is forbidden. |
| Sync schema | UTF-8 JSON with `source`, `dataset_version`, fresh UUIDv4 `request_id` and `records`. Each record has stable UUIDv4 `event_id`, operation, historical ID and positive `document_version` up to 9007199254740991. Only upserts add routing IDs and problem. Echo envelope metadata and ordered `results`. Validate length, position, identifiers, version, status and reason. Distinguish accepted, duplicate, stale and rejected. |
| Retrieval schema | Common envelope plus category ID, department ID, fixed `sanitized_problem` and `limit`. Response echoes the envelope with `matches` containing only historical ID, document version and score. Empty matches are valid. Reject wrong correlation, release, source, repeated IDs, excess results, unknown fields or invalid scores. Drop unknown, stale, withdrawn or ineligible candidates after local lookup. |
| Limits | Sync 1–50 records, target 25, at most 1 MiB. Lookup at most 64 KiB and 1–5 requested results. Both templates 1–2000 characters. Enforce UTF-8 byte limits and actual requested result count in application logic. PostgreSQL import chunks of 250 and verified-worker batches of 100 are unrelated. |
| Scoring | Proposed cosine scores are finite and between 0.60 and 1 inclusive, descending then grievance ID ascending. Calibrate the floor. JanSetu uses local English Jaccard with three common routing features, deduplicates equivalent evidence and breaks ties by newest submission then ID. Keep local top five authoritative during evaluation. Measure overlap and ties. Never blend scores or interpret them as success probabilities. |
| Dashboard | Preserve `{method: "local", status: "ready" or "excluded", items: [...]}` and its local score, evidence and next-step fields. The AI response is an internal candidate list. A direct pass-through would fail the dashboard schema. Keep the existing synthetic disclaimer and the independent verified-history panel. |
| Operations | Proposed 5 s connect, 15 s sync read and 60 s retrieval read require independent historical settings. Run evaluation off the officer response path. Retry transport failures, 429 and 503 after 2/4/8 s plus jitter with stable event IDs and new request IDs. Retain uncertain events. Correct 400/401/409/413/415 separately. Agree how to reconcile malformed 200 receipts before marking any affected record successful. |

## Decision gate

Return the five corrections above to both teams. Before activation, confirm the canonical schema, manifests, timing, score calibration and isolated collection `jansetu_historical_cases`. Exercise mixed receipts, delayed deletion, stale replay, policy changes, release cutover, unauthorized access, empty results and score ties with synthetic data. This review authorizes no integration, migration, credentials or changes to verified-resolution RAG.
