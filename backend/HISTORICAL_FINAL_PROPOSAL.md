# JanSetu × GrievanceAI | Consolidated historical API proposal

**Draft 0.2 · Pending joint review · No backend approval, implementation or deployment**

JanSetu would send approved synthetic templates and receive candidate references. Only JanSetu would join those references to historical evidence and decide what an assigned officer may see. All IDs, release names and scores below are protocol illustrations. The [OpenAPI 3.1 file](HISTORICAL_FINAL_PROPOSAL.openapi.json) defines the exact wire schemas. The cross-field and operational rules below supplement it.

## 1. Responsibilities and access

- **JanSetu** retains its administrator-only, session and CSRF protected, bodyless `POST /api/staff/demo-history/import`. It reads the approved backend CSV, skips existing IDs, records conflicts and owns PostgreSQL, eligibility, release approval, versions and delivery retries. No remote calls from the browser.
- **GrievanceAI** accepts only the projection below, with a dedicated inbox and fixed collection `jansetu_historical_cases`. Namespace IDs by source, release and historical grievance ID. Use local `qwen3-embedding:0.6b` with 1024 dimensions. No client-selected collection, verified RAG data, verified credentials or fallback to verified endpoints.
- **Network** uses private Tailscale from the JanSetu server to `http://100.93.194.76:8000`. Both calls are POST. Use the same corresponding environment variable on both laptops.

| Route | Exactly one required header | Proposed variable |
|---|---|---|
| /api/historical/sync | X-Historical-Sync-Key | GRIEVANCE_AI_HISTORICAL_SYNC_KEY |
| /api/historical/retrieve | X-Historical-Retrieval-Key | GRIEVANCE_AI_HISTORICAL_RETRIEVAL_KEY |

Use separate read and write principals with independent secrets. Fail closed for missing, blank, duplicate, wrong or reused keys. Compare in constant time. No keys, bodies, complaint data, local paths or traces in logs or responses. Log only safe counts, timings, error codes and random request correlations.

## 2. Common wire rules

UTF-8 application/json with one Content-Length. Reject chunked transfer, duplicate JSON keys, non-finite values, unknown fields, invalid types and extra collection selectors. Require every field for its variant. No nulls except invalid identifiers or version in rejected receipts. Use lowercase UUIDv4 for random request and event IDs. Never derive them from a current complaint. Generate a fresh request ID per HTTP attempt and retain event IDs on retry. Echo request_id, source and dataset_version on HTTP 200.

The only source is `SYNTHETIC_DEMO`. Map the local data_origin to this constant. dataset_version is a jointly pinned lowercase release label of 1–64 characters matching `^[a-z0-9][a-z0-9._-]{0,63}$`. Agree out of band on the file digest, category master revision and allowed templates per routing pair before activation. Never treat the example demo-v1 as approved.

Reject an unsupported source or collection with 400 and an unknown or inactive release with 409. For release replacement, pause traffic, withdraw old rows under the active release, confirm removal, switch both configurations, then send the new approved snapshot. Never search across releases. Keep obsolete namespaces inaccessible and their tombstones protected from delayed retries.

## 3. Sync · POST /api/historical/sync

Send 1–50 records, preferably 25, within 1 MiB. Use the same envelope for a single row. The examples are independent, not a replay sequence.

### Single request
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
    }
  ]
}
```
### Single response · 200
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
    }
  ]
}
```
### Batch request with withdrawal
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
      "event_id": "b5ab2b9f-7f16-45f1-9126-b04b0be6cfff",
      "operation": "delete",
      "grievance_id": "GRV-90002",
      "document_version": 3
    }
  ]
}
```
### Batch response · 200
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
      "event_id": "b5ab2b9f-7f16-45f1-9126-b04b0be6cfff",
      "grievance_id": "GRV-90002",
      "document_version": 3,
      "status": "accepted"
    }
  ]
}
```
### Mixed receipt example for three inputs · 200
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
      "status": "duplicate"
    },
    {
      "event_id": "b5ab2b9f-7f16-45f1-9126-b04b0be6cfff",
      "grievance_id": "GRV-90002",
      "document_version": 3,
      "status": "stale",
      "reason": "version_not_newer"
    },
    {
      "event_id": null,
      "grievance_id": null,
      "document_version": null,
      "status": "rejected",
      "reason": "invalid_record"
    }
  ]
}
```

- Upsert fields are exactly those in the single example. grievance_id is a synthetic GRV- plus five digits. Require C plus three digits and D plus three digits, an exact enabled catalog pair and a preapproved problem template for the pair. Only the sanitized template is embedded. A literal [location] placeholder may be approved, never an actual location. Both template fields allow 1–2000 Unicode characters, no blank-only text or controls. No fallback to free text.
- Deny sensitive or identity-hidden categories independently. JanSetu must exclude flagged rows before sending. Privacy exclusion takes precedence over data errors. Retain source-line reasons only on the backend. Exclude raw input, terms, locations, notes, names, contacts, dates, actors, status, actions, feedback, local classifications and other fields outside the schema.
- document_version is an integer from 1 to 9007199254740991. Increment per historical ID in the release on approved updates or withdrawal. Gaps are allowed. Keep the version counter after deletion. Skip-on-reimport remains unchanged. Use an explicit approved change workflow for updates, never CSV row order.
- Process records in input order, including multiple updates to one ID. Validate the envelope first, then validate each record separately. The array schema describes conforming sends. A malformed record in an otherwise valid envelope gets an individual rejection. Return one ordered receipt per input. Echo the submitted version even when stale. For rejected records return null for any invalid ID or version, never untrusted text.
- **accepted** means durable receipt, with indexing pending. Serialize writers and atomically commit all valid changes and receipts. Roll back on storage failure and return 503. **duplicate** means same accepted event UUID and same parsed record in the same source and release, ignoring JSON property order. Compare before version checks. Reuse with different content is rejected as event_id_conflict. **stale** means a different event with an equal or lower version, reason version_not_newer.
- **rejected** reasons are invalid_record, catalog_mismatch, excluded_by_policy, unapproved_template or event_id_conflict. Invalid records change no document state. Inspect each receipt, even on 200.
- **Delete** needs only event_id, operation, grievance_id and document_version. Accept a newer tombstone even for unseen IDs. Hide the document immediately, clear staged text and asynchronously remove its vector. Recheck versions on writes and reads. Only a strictly newer eligible upsert may restore it.
- **Changed eligibility** requires JanSetu to suppress the row immediately and enqueue a higher-version delete even if a prior upload has not been acknowledged. Never send sensitive content in a withdrawal. A rejected upsert is not a withdrawal.

## 4. Retrieve · POST /api/historical/retrieve

Limit the body to 64 KiB. Require an assigned, authorized officer and an eligible current complaint before making a request. If restricted, suppress locally without a call. Send the fixed lookup template approved for the routing pair, never a citizen’s words, terms, location, transcript or current complaint ID.

### Request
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
### Candidate response · 200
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
### No eligible candidates · 200
```json
{
  "source": "SYNTHETIC_DEMO",
  "dataset_version": "demo-v1",
  "request_id": "42a78144-9123-4b20-afe5-127c1065b1f3",
  "matches": []
}
```

Validate exact category_id and department_id against the jointly pinned catalog. Reject invalid pairs or unapproved templates with 400. Return empty matches for a valid but privacy-restricted pair. Search only this source, release, category ID and department ID. Confirm each candidate against the latest eligible indexed version in the separate history inbox. Exclude pending, superseded and deleted versions, deduplicate by grievance ID and cap at the requested limit of 1–5. No retrieval writes.

**Score definition.** Compute cosine similarity as dot product divided by the product of vector norms on the approved templates. Reject invalid or zero vectors. Clamp roundoff to [−1,1]. Propose returning only scores from 0.60 to 1 inclusive, highest first, then grievance ID ascending. A score of 0.83 describes template similarity only. It is neither a success probability nor a verification rating. The threshold needs calibration and identical templates may tie.

**Backend verification.** Reject the whole response on wrong release, source, correlation, schema, repeated IDs, excess hits or invalid scores. Drop unknown IDs, wrong versions and any rows failing live PostgreSQL routing, assignment or privacy checks. Never display an action from a remote payload. Recheck the current complaint too.

**Ranking decision.** Initially evaluate remote candidates alongside the existing local English Jaccard ranking. Keep local term overlap, category template, category/subcategory/department features and existing date/ID tie-breaks on JanSetu. Do not combine the two numeric scales. Keep the existing local top five authoritative during evaluation, including when the remote service fails. Multilingual semantic ranking of raw complaint text remains deferred. Agree on quality criteria before allowing a remote shortlist to narrow officer results.

## 5. Backend-only recommendation rules

Always display “Synthetic demonstration · Not independently verified”. Do not treat a match as government confirmation. Status, actor and feedback affect interpretation only. Use current local evidence in this order.

| Local evidence | Type | Outcome and display |
|---|---|---|
| Privacy exclusion or ineligible assignment | Suppress | No display |
| Submitted | similar_complaint | Unconfirmed, no action shown |
| In Progress | progress_only | Unconfirmed, show documented progress only |
| AI_SYSTEM_DEMO or ai_auto_closed | ai_demo | Unsuccessful for Not satisfied, otherwise unconfirmed |
| Not satisfied | unsuccessful_warning | Unsuccessful, warn against repetition |
| Partially satisfied | partial_action | Unconfirmed, show prior action with caution |
| HUMAN_OFFICER + Resolved/Closed + Satisfied + documented completed intervention | strong_reference | Successful only within the synthetic scenario |
| No feedback, missing evidence or other cases | outcome_unconfirmed | Unconfirmed |

Always flag any AI marker, including on progress and submission rows. Preserve negative or partial feedback warnings on demo cases. Closed status, a referral or a scheduled task alone cannot establish success. Preserve missing actions as null. Show only evidence-supported next checks. Never invent a remedy, prefill an official action or auto-close a complaint.

## 6. Errors, retries and review gates

Request errors contain exactly one error field. Example for HTTP 401
```json
{
  "error": "unauthorized"
}
```

| HTTP | error | Handling |
|---|---|---|
| 400 | invalid_request | Correct malformed envelope, source or query |
| 401 | unauthorized | Check scope and credentials privately |
| 409 | dataset_version_mismatch | Reconcile the pinned release |
| 413 | too_large | Split batch or reduce size |
| 415 | unsupported_media_type | Send JSON |
| 429 | busy | Back off |
| 503 | service_unavailable | Dependency unavailable, preserve outbox |

Proposed connect timeout 5 seconds, read timeout 15 seconds for sync and 60 seconds for retrieval. Retry sync on transport failures, 429 or 503 after 2, 4 and 8 seconds with jitter. Retain unresolved events for later delivery. Never change event identity on uncertain commits. Do not block the officer view on remote retries. No verified-RAG fallback.

**Before enabling either route** agree on the release manifest and approved templates, credential scopes, row-version ownership, disclosure boundary, deadlines and scoring. Test synthetic withdrawal during indexing, duplicate replay, policy changes, cross-release rejection, incorrect routing, empty results, identical templates and closed cases without evidence. These are proposed acceptance checks, not completed endpoint tests.
