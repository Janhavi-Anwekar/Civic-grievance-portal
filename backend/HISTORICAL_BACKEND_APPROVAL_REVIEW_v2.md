# JanSetu historical recommendations — second independent backend review

## Review scope and file identity

**The second reconciliation cannot be distinguished from the first draft in the files available.** The proposal and OpenAPI SHA-256 digests match the first review exactly. The reconciliation report still says source verification is pending and does not define operator requeue authority or limits. The three matching files in Downloads are byte-for-byte identical to the backend copies. This review applies only to the versions below. A different revision on the AI laptop remains unreviewed.

| File in backend | SHA-256 |
|---|---|
| HISTORICAL_FINAL_PROPOSAL_v0.3.md | `24e481dda6bd8230c20fe7bb5b1e21e7ca0882b6e4b4a7f7cd92d7a6c39f217d` |
| HISTORICAL_FINAL_PROPOSAL_v0.3.openapi.json | `ccebe50c7a8eecca273ee17e07ba1a67784ce1c75200facb3815abca28df2228` |
| HISTORICAL_RECONCILIATION_REPORT.md | `f3bf62bce009c4db4b60374ebb534d4da656714dd359d4dd96c469a079f016b1` |
| services/demo_import.py | `8aebfa16d9bf8210c2d8390d56592a10faa67ea18d53fad9c04f8c1fb9bcd272` |

Compared against `HISTORICAL_BACKEND_APPROVAL_REVIEW.md`, `HISTORICAL_CLASSIFICATION_REFERENCE.md`, the importer, session guards, local recommendation service, API and database model. The verdicts concern contract design. No remote endpoint was called or assumed deployed.

| Area | Verdict | Remaining disagreement |
|---|---|---|
| Versioning and recovery | **CHANGES REQUIRED** | Unknown withdrawals, failed-event ownership, fingerprint retention, operator limits and durable cutover recovery remain underspecified. |
| Recommendation classification | **CHANGES REQUIRED** | Section 7 reverses branches 5 and 6 and leaves the keyword rule implicit. The stored data itself agrees with the source. |
| Batch validation and partial rejection | **APPROVED** | None at design level. Enforce the two validation stages in code. |
| Indexing confirmation and reconciliation | **APPROVED** | None for observation semantics. Recovery after an inconclusive result remains in the first finding. |
| Authentication and authorization | **APPROVED** | None for service and staff boundaries. Requeue privileges remain a separate operational decision. |

## 1. Versioning and recovery — CHANGES REQUIRED

Proposal §§3–5 correctly require durable event creation before first transmission, version 1 per approved release member, stable event IDs with fresh request correlation, explicit higher-version updates, unseen-ID tombstones and a deletion barrier. Approval depends on the manifest count. The current count of 672 must never become a hardcoded threshold.

The following are **joint decisions**. The recommended wording describes proposed corrections, not features verified in the supplied files.

| Failure case and evidence | Agreement required |
|---|---|
| A delete is lost and reconciliation returns `unknown`. Section 4 conditions replay on continued eligibility, while §5 requires withdrawal for restricted records. | Apply eligibility to upserts. Replay a still-required delete with its original event ID, release, grievance ID and version even if the source is missing, restricted or removed. Build it from the ledger alone. Keep local suppression until exact confirmation. Follow a known superseding operation and investigate an unknown successor. Never replay a restricted upsert. |
| A vector write fails after acceptance. Sections 3–4 define duplicate receipts, retryable failures and operator review without a complete retry owner or exhaustion rule. | GrievanceAI should own execution retries, lease recovery and read-back under the accepted identity. JanSetu should own transport retries, reconciliation and escalation. Duplicate delivery must not restart work or count as completion. Keep unresolved deletes and failed writes visible and block activation until resolved. |
| Operator requeue and limits. Section 8 gives transport waits of 2/4/8 seconds plus jitter. Section 4 polls after 2/4/8 seconds, then every 30 seconds, escalating at 15 minutes. | These numbers do not define AI worker attempt limits. Agree on automatic attempt and elapsed-time caps, permanent failure handling, who may requeue, audited justification, per-event requeue limits and whether budgets reset. Require a current-version, release-fence and policy check before requeue. No ordinary staff or officer requeue authority. |
| Event ID reuse. Section 5.3 scopes identity to source, release and event ID, compares parsed fields before version order, and ignores batch position and request correlation. Section 5.4 clears staged text. | State which outcomes reserve the ID. Recommended rule: atomically reserve on acceptance, with no reservation on rollback or invalid input. Define behavior for stale and rejected receipts. Retain a canonical content fingerprint after text removal, covering every validated record field including operation. Agree on ordering, encoding, integer representation and string equality. Exact replay returns duplicate without reinstatement. Changed content under a reserved ID conflicts. Retain tombstone high-water marks. |
| A process crashes between old-release withdrawal, local activation and AI activation. Sections 5.5–7 require a watermark, fencing, exact deletion, persisted phase and coordinated pause. | Specify a durable AI draining state that rejects delayed old upserts even at higher versions while allowing withdrawals and reconciliation. Persist both release identities, manifest digests, phase, watermark and outstanding confirmations. Verify both active pointers and manifests before resuming. On disagreement remain local-only. Recheck late privacy withdrawals and prevent automatic rollback into a withdrawn namespace. Name the operators and evidence required to resume. |

The current `demo_grievance_history` table has one primary key per grievance. `import_history()` skips conflicts and cannot stage two revisions of one ID. Separate approved snapshot content, membership, version counters, receipts and withdrawal state will be needed. Ordinary CSV reimport must remain insert-only. Same-release corrections must stay within the pinned manifest or require a new release. The verified-resolution outbox must remain separate.

## 2. Recommendation classification — CHANGES REQUIRED

The function at `services/demo_import.py:37–51` matches the reference verbatim. In a PostgreSQL repeatable-read, read-only transaction on `jansetu_db` at revision `0011_demo_history`, I validated the pinned file against the current category and department masters, compared its accepted IDs and fields with every stored demo row, and separately reran the actual classifier on the stored inputs. **672 IDs matched, with zero row differences.**

| Priority | Source return value | First matching condition | Stored | Replayed |
|---|---|---|---:|---:|
| 1 | `submitted` | Status equals Submitted | 63 | 63 |
| 2 | `ongoing` | Status equals In Progress | 174 | 174 |
| 3 | `unsuccessful` | Feedback equals Not satisfied, including AI cases | 113 | 113 |
| 4 | `ai_demo` | Auto-closed is true or actor equals AI_SYSTEM_DEMO | 63 | 63 |
| 5 | `strong` | HUMAN_OFFICER, Satisfied and a matching action phrase | 10 | 10 |
| 6 | `caution` | Unconditional fallback after all earlier branches | 249 | 249 |
| | **Total** | | **672** | **672** |

The action search uses `re.I` and `\b(check recorded|maintenance action recorded|repaired|replaced|cleared|restored|cleaned)\b`. The function does not detect negation or verify completion. The importer separately validates status, final actor, dates, action quality and privacy. Invalid open AI records and missing final actions are excluded at intake. These are not additional return values.

**Exact disagreement.** Section 7 preserves the six labels and leaves classification local, but lists caution fifth and strong sixth. It uses “adequate action” without defining the source predicate. A caution-first formulation would require the precise complement of the strong test. The current wording cannot establish equivalence. Put strong fifth and the unconditional fallback sixth. Cite the pinned source predicate as authoritative. Keep warnings about evidence as display guidance only. A different evidence policy requires separate approval and a reclassification decision.

### Evidence audit of all ten strong rows

Every row below is synthetic, has actor HUMAN_OFFICER, feedback Satisfied and auto-close false. Each action was examined individually. The two evidence codes refer to the exact wording pattern found in those records.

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

- **A — four rows.** A leakage/pressure check was recorded. The match is `check recorded`. No corrected fault or successful follow-up is stated.
- **B — six rows.** A site inspection was scheduled and a road maintenance action recorded. The match is `maintenance action recorded`. The text does not confirm a completed repair.

All ten qualify under the current keyword rule. None of the ten descriptions explicitly establishes that the underlying problem was fixed. Retain the synthetic and unverified labels. Never use these examples as official verification or automatic closure evidence.

## 3. Batch validation and partial rejection — APPROVED

Section 3 and OpenAPI POST `/api/historical/sync` agree. The receiver uses `SyncRequest` with 1–50 unrestricted JSON elements, up to 1 MiB. The producer uses `SenderBatch` whose item schema matches `ValidRecord`. Strict parsing rejects duplicate keys anywhere before writes. Individual malformed records receive positional rejections. Valid siblings and receipts commit together or roll back on storage failure. The mixed example returns accepted, rejected, accepted. Validate the entire response, ordered echoes and null handling before advancing any entry. Missing or malformed receipts remain uncertain. Ordinary SQL import batches of 250 do not set the network limit. No remaining disagreement.

## 4. Indexing confirmation and reconciliation — APPROVED

Section 4 and the OpenAPI read-only POST `/api/historical/reconcile` agree on 1–50 exact checks under the sync scope. The schema permits `indexed` only for upserts and `deleted` only for deletes. Both require current-version read-back, and deletion requires earlier writers to drain and the tombstone to persist. A failed state requires a reason and Boolean retryability. Queued and processing remain unresolved. Unknown and superseded provide no removal proof. Enforce ordered tuple equality and a consistent ledger view outside schema validation. A receipt or a search miss cannot establish completion. No disagreement on the observation contract.

## 5. Authentication and authorization — APPROVED

Section 1 and OpenAPI separate `X-Historical-Sync-Key` for sync and reconciliation from `X-Historical-Retrieval-Key` for retrieval. Separate backend-only credentials and a private server boundary are compatible with the existing local guards. No keys were read or generated.

- `api/dependencies.py` checks active sessions, expiry, revocation, roles and CSRF. `api/demo_history.py` reserves import for administrators with CSRF. Import alone grants no remote authority. Require separate audited, manifest-bound admin authorization and keep mandatory privacy withdrawals independent of ordinary delivery grants.
- `services/demo_history.py` checks officer assignment, department ID and slug. `services/rag_retrieval.py:query_for` checks open status, transfer, routing, supported template, policy and privacy. Recheck current session, assignment, historical visibility and release before and after the remote wait. Local admin reads remain available. Skip remote calls for admin views, unassigned cases and submission prefetch.
- Send only the approved templates and minimal routing or event fields. Keep local English Jaccard results authoritative and remote cosine scores separate. No verified-RAG fallback, direct browser access or automatic closure. These are design requirements, not claims of deployed protection.

## Next bilateral decision

First compare the AI laptop's three file digests with this review and supply distinguishable revised copies if they differ. If the copies match, amend §§3–5 and §7 to settle the recovery commitments and source precedence above. Agree on the release and template manifests, retry and requeue budgets, release operators and activation evidence before implementation sign-off.

Only this review document was created. No source code, database records, migrations, credentials or RAG services were changed.

## Overall verdict

NOT APPROVED
