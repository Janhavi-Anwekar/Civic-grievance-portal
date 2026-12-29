# JanSetu historical recommendations — backend approval review of Draft v0.3

**Overall verdict — NOT APPROVED**

The three proposed operations can be added while preserving local ranking, staff APIs and verified-resolution RAG. Two issues need a written decision first. Section 7 does not reproduce the classifier's exact precedence and evidence rule. Sections 4–5 leave an ambiguous recovery path for an unconfirmed privacy withdrawal and an accepted event whose indexing fails. Neither issue requires a change to the current dashboard contract.

| Area | Verdict | Finding |
|---|---|---|
| 1. Batch validation | APPROVED | The permissive receiver envelope and strict per-record schemas now support partial success. |
| 2. Indexing confirmation | APPROVED | The read-only reconciliation contract distinguishes durable acceptance from exact index or removal confirmation. See §3 for recovery after an inconclusive observation. |
| 3. Versioning and recovery | CHANGES REQUIRED | Specify replay of deletes independently of row eligibility, failed-work ownership, conflict identity and release fencing. |
| 4. Classification | CHANGES REQUIRED | All six strings match. Steps 5–6 and the definition of adequate evidence need correction. |
| 5. Authorization | APPROVED | The proposed division of responsibility fits the current guards. Remote approval, service credentials and post-wait checks are future work. |

Approval of an area covers its design only. No deployed AI endpoint, live indexing, deletion, access control or recovery behavior is certified here.

## 1. Batch validation

The prior whole-batch rejection issue is resolved. The OpenAPI POST `/api/historical/sync` references `SyncRequest`, whose `records.items` is unrestricted. The producer's `SenderBatch` uses the same strict item definition as `ValidRecord`. Enforce 1–50 elements, preferably 25, and 1 MiB for the entire body. The existing 250-row SQL insert chunks in `services/demo_import.py` are unrelated.

- Reject invalid authentication, framing, media, size, envelope, source or release before writes. Duplicate JSON names anywhere, malformed JSON and nonfinite numbers require strict parsing before object construction. OpenAPI alone cannot detect them. Do not let framework coercion convert booleans or numeric strings to versions.
- For valid envelopes validate items independently, in order. A delete has only operation, event ID, historical ID and version. Upserts also require category, department and an approved problem. Invalid items get individual rejections. Echo validated identifiers and versions independently, using null for each invalid one. Valid siblings and receipts commit atomically or roll back on storage failure. All-rejected valid envelopes still receive ordered HTTP 200 receipts.
- JanSetu must check exact echo fields, number and order of results, tuple identity and reason combinations before advancing any entry. An incomplete or malformed 200 makes the batch uncertain. Resolve uncertainty per event. Never replay a now-restricted upsert. Explicitly test same-ID ordering, all-rejected batches and transaction rollback during implementation.

## 2. Indexing confirmation

POST `/api/historical/reconcile` with the historical sync scope is suitable as a read-only operation. It accepts 1–50 fully validated checks within 1 MiB. Require a consistent snapshot and one result in the exact input order. Match source, dataset version, fresh request ID and each event ID, grievance ID, document version and operation. An unknown release is a 409. An unknown tuple within an authorized release is a state observation.

| State | JanSetu treatment |
|---|---|
| `queued`, `processing` | Persist and poll. Recover expired processing leases. |
| `indexed` | Confirm only the current upsert after successful vector write, exact namespace/ID/version read-back and conditional ledger commit. |
| `deleted` | Confirm only the current delete after earlier writers drain, physical absence is read back and the durable tombstone remains. |
| `failed` | Require a safe reason and Boolean retryable flag. No completion credit. |
| `superseded` | Follow the newer local event. If the successor is missing locally, stop and investigate drift. |
| `unknown` | No exact accepted tuple. No conclusion about vector presence or absence. |

A sync receipt of `accepted` or `duplicate`, a search miss, or a timeout cannot satisfy either completion barrier. The schema rejects an indexed delete and a deleted upsert. It accepts reversed observation order structurally, so compare positions in the client. Poll after 2, 4 and 8 seconds and then every 30 seconds. Escalate unresolved work after 15 minutes without erasing it.

## 3. Versioning, replay and release changes

**What fits.** Pin the release, reviewed file digest, master revision, approved membership and both template manifests. Start each approved member at version 1, persist its canonical event before dispatch and enable lookup only after reconciliation of all current members. Never hardcode the observed row count. Use fresh correlation per attempt and stable event IDs on retries. Serialize writes by source, release and historical ID. Preserve positive high-water marks through deletion. A newly authorized higher version may restore a member. A changed pinned snapshot needs a new release.

**Current implementation gap.** `models/demo_history.py` and migration `0011_demo_history` use a single grievance-ID primary key. `import_history()` skips duplicates and existing IDs without comparing changed content. Its reviewed file hash is not a delivery ledger. There is no historical release pointer, staged snapshot, membership diff, event journal, lease, version counter, tombstone or reconciliation store. The genuine outbox and worker have separate semantics. Do not share them. A staged release needs its own approved row content or immutable row revisions as well as membership so reused IDs can have different evidence. Keep ordinary reimport insert-only.

**Required clarifications to §§3–5**

1. **Lost withdrawal.** Section 4 says to replay an unknown event “if still eligible.” A delete can be required precisely because the row is no longer eligible. If a delete never reached the server and reconciliation returns unknown, replay the exact ID-only delete while its withdrawal mandate remains current. Do this even for a missing, restricted or removed row. Never rebuild the delete from sensitive text. If a newer event supersedes it, follow that event and verify the required end state. An uncertain upsert that becomes restricted must be fenced and superseded by a higher-version delete.
2. **Accepted but failed.** Section 3 makes an exact replay a duplicate. Section 4 says to retry temporary failures without assigning ownership of a terminal failed event. Specify that the AI worker requeues retryable indexing or removal failures under the accepted identity and recovers interrupted leases. JanSetu polls and escalates. Define the operator recovery action after exhaustion or permanent failure. A duplicate receipt alone must never restart or certify indexing. Keep failed withdrawals suppressed and block cutover until confirmed.
3. **Replay and tombstone integrity.** Define “used event ID” as an accepted tuple or explicitly specify persistence for rejected IDs. Recommended order is strict item validation, accepted-event identity comparison, then version checks for new events. Same canonical event yields duplicate without reapplying it, changed content yields conflict, and another event at an equal or lower version is stale. Use a retained canonical fingerprint for replay checks after staged text is purged. Never revive retired content on replay.
4. **Cutover and interruptions.** Preserve the proposed staged-only sync, outbox watermark, paused remote reads, old-release withdrawal including reused IDs, exact deletion barrier, atomic local switch and coordinated AI activation. Specify a durable AI-side draining phase that rejects even delayed higher-version old upserts while still accepting withdrawals and reconciliation. Recheck staged membership and required deletions after privacy changes. Record how operators verify both active release pointers before resuming. After interruption resume from the recorded phase, keep remote reads disabled on disagreement and permit only reconciliation of retired releases. Clarify that a same-release correction must stay within the approved manifest or require a new release.

## 4. Classification compared directly with source

The function in `HISTORICAL_CLASSIFICATION_REFERENCE.md` matches `services/demo_import.py:37–51` verbatim. The database check constraint, API literal and dashboard use the same six values. The importer calls `classify` only after validation. The first matching branch wins.

| Source priority | Return value | Exact rule after earlier branches |
|---|---|---|
| 1 | `submitted` | Status equals `Submitted`. |
| 2 | `ongoing` | Status equals `In Progress`. |
| 3 | `unsuccessful` | Feedback equals `Not satisfied`, including AI cases. Preserve the separate AI badge. |
| 4 | `ai_demo` | Boolean auto-close is true or actor equals `AI_SYSTEM_DEMO`. This includes partial feedback unless an earlier branch matched. |
| 5 | `strong` | Actor equals `HUMAN_OFFICER`, feedback equals `Satisfied`, and the case-insensitive whole-word action search matches. |
| 6 | `caution` | Unconditional fallback, including partial or absent human feedback and satisfied humans without a keyword match. |

The exact action pattern is `\b(check recorded|maintenance action recorded|repaired|replaced|cleared|restored|cleaned)\b` with `re.I`. Status, actor and feedback comparisons are case-sensitive. Only `validate()` restricts final rows to Resolved or Closed, valid dates and actors, non-placeholder action text and at least three ASCII letter sequences. Open rows require `NOT_RESOLVED`, no auto-close or resolution date, and no action for Submitted. Privacy-excluded and invalid records never receive a classification.

**Required correction to §7.** Put the positive strong predicate fifth and the unconditional caution fallback sixth. Reversing these can be equivalent only if “insufficient evidence” is defined as the exact complement. The draft does not define it that way. Preserve the current six stored values and describe strong as a synthetic keyword signal only. A stricter completed-work policy would require separate backend approval, tests and a decision on historical reclassification. Do not silently apply that policy on the AI laptop.

**Observed impact.** Replaying the source classifier in memory over the pinned CSV after the previously identified privacy and routing exclusions yielded 63 submitted, 174 ongoing, 113 unsuccessful, 63 AI demo, 10 strong and 249 caution. Six strong examples mention scheduling plus a recorded maintenance action. The other four match a recorded check. Even a synthetic negated phrase such as “not repaired yet” matches strong for a satisfied human final case. The function does not establish completion. Of 93 AI-flagged examples, 30 negative cases remain unsuccessful and 28 partial cases remain AI demo. `DemoHistoryPanel.tsx` shows feedback and AI labeling. It does not provide a dedicated partial-warning field. Keep that distinction explicit.

## 5. Authorization and privacy

The existing five routes under `/api/staff/demo-history` can remain unchanged. `api/dependencies.py` checks session validity, expiry, revocation and active users. `api/demo_history.py` requires admin plus CSRF for local import and admits admins and officers for reads. `services/demo_history.py:visible` filters officers by department and enforces row and master visibility. Its recommendation path checks assigned officer ID, official department and user department slug. Admin reads remain local.

- A separate audited administrator approval must bind a remote job to a precise manifest. Define grant expiry and revocation. Stop ordinary sends on revocation while preserving mandatory privacy withdrawals. Import alone confers no remote authority.
- Reuse the local eligibility conditions in `services/rag_retrieval.py:query_for` without invoking its verified retrieval client. Reject terminal, rejected, transferring, misrouted, unsupported, sensitive, identity-hidden or policy-disabled cases. Recheck session, role, ownership, release, current case and historical rows from fresh local state before dispatch and after waiting. Discard results after a transfer, suspension, logout or policy change. No admin-only dispatch, submission prefetch or user identity on the wire.
- OpenAPI binds sync and reconciliation to `X-Historical-Sync-Key` and retrieval to `X-Historical-Retrieval-Key`. The proposed historical settings are absent from current configuration. Use distinct backend-only credentials, reject duplicates and reuse, restrict the AI service to the authorized backend node, and keep all existing keys separate. Header presence alone proves no staff authorization.
- Send only allowlisted historical problem templates and routing IDs for upserts, fixed templates for lookups and minimal identity fields for withdrawals. Map `responsible_department_id` to `department_id`. Never serialize the complete Query or historical row. The current importer's location substitution alone cannot guarantee safe future releases. No current case identifiers, free text, local terms, location, evidence, actions or feedback belong in the remote projection or logs.

## Implementation fit and bilateral sign-off

**OpenAPI is implementable additively after clarification.** It cannot be enabled by pointing the current verified client at new routes. Separate historical persistence, a scoped worker, service authentication, strict response checks and asynchronous evaluation are missing capabilities. Preserve the local `method=local`, `ready/excluded` and `items` response, English Jaccard top five and existing tie-breaks. For remote evaluation enforce 64 KiB, limit 1–5, unique historical IDs, exact release and version, descending finite cosine scores in [0.60, 1] and ascending ID ties. Empty matches are valid. Reject malformed envelopes and suppress stale or invisible rows. Do not blend score scales or use similarity to authorize closure.

Both teams must settle the §3 recovery and fencing rules, §4 evidence wording, template and membership manifests, service scopes, release authority and activation procedure. Confirm the proposed 5-second connect, 15-second sync/reconcile read and 60-second retrieval read budgets, retry ownership and polling load. Calibrate the cosine threshold and define overlap criteria before remote candidates can influence the dashboard.

**Verification record.** The draft Markdown and OpenAPI digests match the reconciliation report. The local v0.2 OpenAPI copy with the “(1)” suffix also matches its reported baseline. The reviewed importer SHA-256 is `8aebfa16d9bf8210c2d8390d56592a10faa67ea18d53fad9c04f8c1fb9bcd272`. Independent in-memory checks covered the 36 examples, seven Markdown fixtures, array bounds, permissive malformed elements, strict sender mismatch, mixed item order, invalid operation/state pairs and reversed observations. These were targeted structural and source checks. No endpoint calls, live fault injection, database operations, credential changes or implementation work were performed.

**Final overall verdict — NOT APPROVED.** Resolve the two areas marked CHANGES REQUIRED and return the amended sections for sign-off.
