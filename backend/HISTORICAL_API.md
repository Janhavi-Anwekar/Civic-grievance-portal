# Historical references · v0.3 deployment

Use the [approved wire schemas and examples](historical_contract_handoff/HISTORICAL_FINAL_PROPOSAL_v0.3.openapi.json). Keep these bytes unchanged. The service checks their SHA-256. Use the existing server Python environment with jsonschema, Chroma and local Ollama. No CSV import on AI.

## JanSetu calls

POST via the private backend only to http://100.93.194.76:8000. Restrict network access to the backend node. Use UTF-8 application/json, one Content-Length, no chunking and a fresh lowercase UUIDv4 request_id each attempt. Provision independent server-side values on both laptops before starting the server. Keep existing server credentials unchanged.

| Path | Header | Environment variable |
|---|---|---|
| /api/historical/sync | X-Historical-Sync-Key | GRIEVANCE_AI_HISTORICAL_SYNC_KEY |
| /api/historical/reconcile | X-Historical-Sync-Key | GRIEVANCE_AI_HISTORICAL_SYNC_KEY |
| /api/historical/retrieve | X-Historical-Retrieval-Key | GRIEVANCE_AI_HISTORICAL_RETRIEVAL_KEY |

After administrator approval send 1–50 records (target 25, 1 MiB maximum). Example only, replace release, IDs and templates with authorized data.

~~~json
{"source":"SYNTHETIC_DEMO","dataset_version":"demo-v1","request_id":"42a78144-9123-4b20-afe5-127c1065b1f3","records":[{"event_id":"a621dcbb-b286-47d8-9a9c-deceb443fabc","operation":"upsert","grievance_id":"GRV-00000","document_version":1,"category_id":"C003","department_id":"D002","problem":"Water is leaking continuously from a pipeline near [location]."}]}
~~~

Validate every ordered results entry. Acceptance starts asynchronous work. Reconcile with the same envelope, fresh request_id and checks replacing records. Each check has only event_id, operation, grievance_id and document_version. Poll at 2/4/8 seconds and then every 30 seconds. Escalate at 15 minutes. Require indexed or deleted for the current event. Persist obligations across restarts. Replay unknown withdrawals with the identical four fields and operation delete even after source removal. Recheck authorization before replay of unknown upserts. Reconcile superseding events. Increment above every issued version for changes, including privacy withdrawals. Never increment to retry an accepted failure. AI retries transient failures with capped backoff. Duplicate receipts do not retry. A 409 requires release reconciliation.

Retrieve only after officer authorization and privacy checks, using a fixed approved lookup (64 KiB maximum). Recheck after waiting.

~~~json
{"source":"SYNTHETIC_DEMO","dataset_version":"demo-v1","request_id":"a493c865-1fb5-417b-b50b-b1f126c450b9","category_id":"C003","department_id":"D002","sanitized_problem":"Water pipeline leak","limit":5}
~~~

Illustrative HTTP 200 response

~~~json
{"source":"SYNTHETIC_DEMO","dataset_version":"demo-v1","request_id":"a493c865-1fb5-417b-b50b-b1f126c450b9","matches":[{"grievance_id":"GRV-00000","document_version":1,"score":0.91}]}
~~~

Zero to five candidates, exact catalog pair, cosine at least 0.60, descending then ID ascending. JanSetu joins the active PostgreSQL snapshot by release, ID and version and rechecks visibility. Keep classifications, warnings, prior actions and advice there. Strong is a synthetic keyword reference and cannot establish a fix. Never close complaints. Keep local ranking authoritative during evaluation.

## Local release operations

Protect code, operator list, storage and audit with Windows ACLs. Only named elevated AI operators listed one DOMAIN\account per line in historical_operators.txt beside historical_admin.py can use the local CLI. No remote administration. Record deployment evidence under a change ticket. The service creates historical_storage/delivery.sqlite3, worker.lock and vectors (jansetu_historical_cases). Back up the ledger with the release evidence.

Independently approve a UTF-8 JSON manifest and pin SHA-256 of its exact bytes out of band. Required fields follow. All hashes are lowercase hex. Use historical.digest(value) for template hashes (compact sorted JSON, literal UTF-8, no trailing newline).

- source equals SYNTHETIC_DEMO and dataset_version is the approved slug.
- file_sha256 identifies the backend snapshot. JanSetu verifies the source file. master_sha256 must equal category_master.get_category_master().sha256.
- members maps each eligible historical ID to digest([category_id, department_id, problem]). Exclude private rows before producing this list.
- queries maps each approved category_id:department_id pair to digest(sanitized_problem), one fixed template per pair.
- limits contains integer attempts (1–100), seconds (1–86400) and resets (0–20). Agree actual budgets before staging. A reset applies only to one current exhausted job.

From the project directory with the server interpreter, use these PowerShell forms with approved deployment variables.

~~~powershell
python historical_admin.py stage $release --manifest $manifest --pin $pin --ticket $ticket --expires $unixExpiry
python historical_admin.py status $release
python historical_admin.py requeue $release --pin $pin --ticket $ticket --event $eventId
python historical_admin.py activate $release --pin $pin --ticket $ticket
python historical_admin.py resume $release --pin $pin --ticket $ticket
~~~

Stage before sync. Use grant with --expires to renew ordinary delivery or revoke to stop it. All mutations require --pin and --ticket. Withdrawals remain possible until retirement. Requeue only after remediation. Changed content requires a new immutable release.

For replacement, stage and reconcile the new set. Pause remote reads, pause then drain the old release, and withdraw every previously dispatched old ID including uncertain sends. Confirm every deletion and every new indexed member against the backend ledger. Stop on any gap. Switch the backend pointer under its own authorization, retire the drained release, then activate the new one paused. Compare both durable pointers, pins and barrier evidence under the ticket before resume. After interruption inspect status and reconcile before continuing the first incomplete step. Never restore drained content. A missing or withdrawn manifest member blocks activation or resume until repaired or replaced.
