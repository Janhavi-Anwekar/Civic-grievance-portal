# JanSetu RAG delivery

Run from the backend directory using the backend virtual environment. Deploy the
migration before starting the updated API. Run one supervised worker process per
deployment, restarting on failure. Additional processes can share the queue.

    python -m alembic upgrade head
    python -m uvicorn main:app --host 127.0.0.1 --port 8000
    python -m scripts.rag_worker

Supply CIVIC_API_AI_BASE_URL (the AI server origin) and GRIEVANCE_AI_RAG_SYNC_KEY
through the backend environment. Keep the separate extraction key unchanged.
The worker refuses an empty or reused key. Use a trusted private network for HTTP.
CIVIC_API_RAG_CONNECT_TIMEOUT_SECONDS defaults to 5 and
CIVIC_API_RAG_READ_TIMEOUT_SECONDS to 30.

## Operation

* Use python -m scripts.rag_worker --status for database counts and last result
  timestamps. A running worker emits JSON heartbeats about once per minute.
  Monitor the process and heartbeat age separately from delivery counts.
* --once reconciles up to 100 changed documents and processes one due batch.
* After correcting configuration or validation problems, --retry-failed requeues
  all parked events without changing event IDs. It exits without sending.
  Review stale events separately against the AI document version.
* A committed claim has a two-minute lease. Row locks protect active sends.
  Temporary failures retry after 5 seconds, doubling to one hour plus jitter.
  Missing or unrecognized replies are retried. Check logs for protocol mismatch.
* Keep rag_documents and rag_outbox in the same backups as complaints. Never
  truncate them or downgrade after deployment without a recovery plan. Losing
  the document UUID/version mapping can leave remote documents orphaned.
* Correct resolutions using the existing versioned workflow. Database triggers
  reject in-place rewrites of resolution facts. Master-data or review changes
  invalidate queued content and schedule a fresh Phase 1 evaluation. A request
  already in flight may finish before a newer tombstone reaches the receiver.

## Contract and verification

The wire ID is a stable random UUID per complaint. Approved templates are English.
The client expects results[] entries with event_id and status. Verify these
assumptions against the other laptop before production rollout.
For a synthetic integration run use a fresh, migrated, disposable database named
staffrag* at 127.0.0.1 port 56147 via CIVIC_API_DATABASE_URL and run
python -m tests.rag_checks. This uses HTTPX MockTransport and leaves synthetic
rows behind. Never point an active delivery worker at this database.
Use a separate fresh database for python -m tests.staff_workflow_checks.


## Staff retrieval

The FastAPI backend sends POST /api/rag/retrieve to CIVIC_API_AI_BASE_URL.
Set GRIEVANCE_AI_RAG_RETRIEVAL_KEY privately in the backend runtime, using the
same value as the AI retrieval service. Never expose the key to Vite. Restart
the backend after supplying it. Neither the extraction nor the sync key is
accepted in its place. The dedicated header is X-RAG-Retrieval-Key.
CIVIC_API_RAG_RETRIEVAL_TIMEOUT_SECONDS defaults to 8 (maximum 60).
CIVIC_API_RAG_CONNECT_TIMEOUT_SECONDS also limits connection establishment.
Use a trusted private network for the configured HTTP origin.

Both submission flows schedule best-effort retrieval after the response.
Only the allowlisted English Phase 1 category template, category and department
IDs, policy flags, language and a random request UUID leave JanSetu. Queries
within one category are intentionally identical apart from the UUID. Missing
templates, invalid mappings, transfers, final cases and policy exclusions
suppress retrieval. A new assignment or reopening is checked on the next read.

GET /api/staff/cases/{cid}/recommendations requires an enrolled administrator
or the currently assigned officer in the matching department. Open an assigned
case on the officer desk or follow View complaint details. The read-only panel
polls while visible in the component tree. Responses contain status and items.
A ready response with zero items means no current eligible local matches.
No recommendation is copied to a resolution form or used to change case status.

The expected AI reply echoes request_id and contains status and results.
Successful statuses are ok or success. Empty replies may also use no_match,
no_matches, no_results or empty. Each result must include document_id (UUID),
document_version (positive integer), category_id, responsible_department_id,
sanitized_problem, sanitized_resolution, resolved_at, verified_at and a numeric
similarity_score (also accepts similarity or score) between -1 and 1.
Only references and scores are cached. Each read joins the current published
document version to a delivered upsert, excludes the current case and checks
the Phase 1 snapshot again. Unknown, stale or withdrawn records are omitted.
Historical text and dates come only from the locally approved version.

The API process coalesces identical searches and caches positive results for
120 seconds, empty results and failures for 30 seconds, and HTTP 401/403 for
300 seconds. Caches are independent across processes. Restarting loses only
the cache. A staff read schedules a new search on a miss. No new migration,
worker or dependency is needed. Check backend logs for rag_retrieval_failed
and rag_prefetch_failed. Log entries omit request and response content.
Run python -m unittest tests.test_rag_retrieval for synthetic offline checks.

