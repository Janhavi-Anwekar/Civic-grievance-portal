# Historical cases | Contract comparison

**Decision requested · Review draft 0.2 · No backend approval or implementation**

The two drafts cannot interoperate as written. The decisive difference is who can see historical evidence. JanSetu proposes a private candidate search that returns IDs. GrievanceAI v0.1 proposes exporting case details and generating recommendations remotely. **Recommend ID-only search with version checks.** It preserves JanSetu’s current officer workflow, limits data movement and prevents stale historical actions from reaching officers.

## Sources and scope

- `DEMO_HISTORY.md` in GrievanceAI describes JanSetu’s local import and ranking, then an illustrative remote exchange. It explicitly leaves remote routes and authorization open.
- `Historical-Cases-PROPOSED.md` defines the AI v0.1 design, operational rules, eligibility and classifications.
- `Historical-Cases.openapi.json` formalizes v0.1 using OpenAPI 3.1. Its strict object schemas reject both backend request examples. The backend match example also fails the AI response schema.

This review compares documents only. Backend behavior below is reported by its author and has not been tested against a running backend.

## Decision matrix

| Topic | JanSetu backend | AI draft and schema | Recommended resolution |
|---|---|---|---|
| Local import | Admin session and CSRF, bodyless POST /api/staff/demo-history/import, pinned local file after revision 0011_demo_history | Backend owns import | Retain local operation unchanged. Exclude it from the AI spec. |
| Remote routes | No method or route finalized | POST /api/historical/sync and POST /api/historical/retrieve | Adopt AI routes only for synthetic history. Neither verified RAG route participates. |
| Authentication | Separate scope, header names open | X-Historical-Sync-Key and X-Historical-Retrieval-Key | Adopt two distinct service credentials. Staff session stays local. |
| Sync input | source + records, four fields per record | events array, upsert with 19 properties including actions and location | Adopt records and minimal text. Add event ID, operation, document version, release and correlation. |
| Sync response | Wants one acknowledgement per source ID | Ordered results keyed only by event_id | Include both IDs and submitted version. Distinguish durable acceptance from completed indexing. |
| Retrieval input | source, category_id, department_id, sanitized_problem, limit | request_id, complaint_text, category label, department_id, locations, flags, max_results | Keep backend vocabulary plus random request_id and dataset_version. Never forward a current case ID. |
| Retrieval response | source and matches containing grievance_id and score | request_id, status and rich results containing similarity_score, facts and advice | Echo source, release and correlation. Return matches with ID, version and score only. JanSetu loads all evidence locally. |
| Exclusions | Local privacy checks precede validation and repeat at display time | AI also checks sensitive and identity flags, allows broad location | Apply local gates before all sends and before rendering. AI checks catalog and templates. No location or flags on wire. Withdraw previously sent rows. |
| Recommendation | Officer interpretation based on local status and feedback | AI derives seven types, outcome, caution and next steps | Preserve conservative rules in JanSetu only. Never use outcome as similarity. |
| Batch and response size | Sync limit open, officer sees up to five | 1–50 events, 25 recommended, 1 MiB sync, 64 KiB lookup, 1–5 hits | Adopt AI limits and validate number of matches against requested limit. |
| Dataset and row versions | Wants dataset version and stale-result rejection. Local reimports skip existing IDs | Per-document versions but no dataset version | Add a pinned release namespace plus per-ID monotonic versions. Local import stays insert-only. |
| Duplicates and deletion | Wants idempotency, withdrawal and privacy change handling | UUID receipts, version checks and tombstones | Adopt these with immediate local suppression and an explicit release cutover. |
| Ranking | Local English Jaccard, shared template and classification features. Dates and IDs break ties | Cosine on problem text, proposed 0.60 cutoff, locality then taluka then ID | Separate remote candidate scores from local ranking. No remote location. Use ID for remote ties. Do not blend or compare scales. |
| Errors and timeouts | Open | 400/401/413/415/429/503, no agreed deadlines | Retain codes, add 409 for wrong release and concrete client deadlines. |

## Field ownership

| Source or v0.1 field | Consolidated exchange | Owner and rationale |
|---|---|---|
| data_origin / source_type / synthetic / independently_verified | source = SYNTHETIC_DEMO per envelope | JanSetu always displays synthetic and unverified labels. |
| grievance_id | Sync record and receipt, retrieval hit only | Historical key only. No current complaint identifier. |
| complaint_text | Approved problem template on upsert, fixed sanitized_problem on lookup | Raw text and English terms remain local. |
| category_id, department_id | Both requests | Match exact catalog pair. Labels and subcategory remain local. |
| broad_location_taluka, broad_location_locality | Omitted | No remote geographic tie-break. |
| status, resolution_text, citizen_feedback, resolution_actor, ai_auto_closed | Omitted | Read live from PostgreSQL after eligibility check. |
| sensitive, identity_hiding | Omitted | Local exclusion, remote catalog guard and deletion on change. AI cannot infer per-row flags from a template. |
| submission_date, resolution_date, priority, sla_days | Omitted | Local display, tie-breaking and audit only. |
| recommendation_type, outcome, caution, suggested_next_steps | Omitted | Local evidence-based rendering. Neither system asserts government verification. |
| request_id, event_id, document_version, dataset_version | Protocol metadata | Correlation, replay prevention, freshness and release isolation respectively. |

## Risks that require explicit agreement

1. **Template collisions.** With identical category templates many scores can be identical or near 1. A five-hit shortlist can miss a better local match. Keep the existing local officer ranking authoritative. In evaluation, measure overlap with the full eligible local top five before enabling remote influence.
2. **Withdrawal gap.** AI cannot detect a newly restricted PostgreSQL row. Block it locally immediately, enqueue a higher-version delete and never render without a fresh join.
3. **Data quality.** AI v0.1 reports 800 IDs, 127 excluded for privacy, one excluded C018 with a blank department and another C021 mapped to D017 instead of D012. Its upper bound of 672 is not an approved import total. Confirm against the backend-pinned release. Preserve all local rejection reasons and overlapping missing-action counts.
4. **Schema limits.** The old AI schema permits scores below its prose cutoff, cannot enforce action/status consistency, and lacks a request-level dataset version. The new schema enforces the score range and release field. Template allowlists, cross-record versions, role checks, dynamic limits and receipt ordering still require application checks.
5. **Operational sign-off.** Both teams must agree on the release and template manifests, projection, key names, retry budget, score cutoff, ranking mode and withdrawal test before enabling either route.

See [consolidated proposal](HISTORICAL_FINAL_PROPOSAL.md) and [OpenAPI 3.1](HISTORICAL_FINAL_PROPOSAL.openapi.json).

