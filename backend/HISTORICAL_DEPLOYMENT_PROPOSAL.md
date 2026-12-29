# JanSetu historical deployment proposal · v0.3

**Candidate only. No grant, transmission or activation.** Both operators must explicitly accept the same manifest bytes, limits and ticket before staging.

## Release to approve

| Field | Proposed value |
|---|---|
| Source and release | `SYNTHETIC_DEMO` / `jansetu-demo-v1` |
| Collection | `jansetu_historical_cases` |
| Reviewed membership | 672 historical IDs and 25 category/department lookup pairs |
| Manifest | `historical_candidate.json` (compact UTF-8, no trailing newline) |
| Manifest SHA-256 | `efc5225fcbcc61f3100f2e45b8a570a00dfb3fd5c809b5be4d76272ad10b79bf` |
| Synthetic file SHA-256 | `9905f710bdf8033cd9f88d14a93566f937c3b04da63ac8d9c04b1aa97c9f1d67` |
| Expected AI category master SHA-256 | `1d80dc4372352584c1af105edfabfc373d2277e8b38abf42e8211f18f7cc878b` |
| Approved OpenAPI SHA-256 | `ba83954510f5f1e0b930b815c5893c7e92c6ec5a58b1c76247ee735ccda5747a` |

The wire manifest contains IDs and hashes, no complaint text or credentials. Count is derived from membership. Each member hashes the ordered array of category ID, department ID and approved historical problem. Each query hashes its fixed lookup template.

**Preflight gate.** The candidate uses the AI handoff master digest. The available backend CSV hashes to `ac74d7cf079cba9f1d4d668151be216285b42eac82a6e021c1fd0c6404e74c94`. Its 30 rows agree with local PostgreSQL. This does not establish cross-laptop equivalence. The AI operator must confirm the runtime master digest and both sides must compare the eligible routes and approved template hashes before acceptance. Stop on disagreement. Reissue a reviewed manifest and pin if needed. Do not reuse a staged slug for changed content.

## Limits and authority

- AI job budget per accepted event: 5 attempts including the first, 900 seconds maximum, one audited reset after remediation. Proposed AI retry delays are 5, 10, 20 and 40 seconds with jitter, bounded by the budget. These AI delays are operational settings outside the wire manifest.
- JanSetu sends 25 per batch, 27 initial batches. On transport failure, 429 or 503, use 2/4/8-second backoff with jitter. Reconcile uncertain sends before replay. Poll at 2/4/8 seconds, then every 30 seconds. Escalate at 15 minutes. Never clear a withdrawal obligation on exhaustion.
- One named JanSetu administrator authorizes the pinned ticket through a session with CSRF. Propose a 24-hour initial grant with explicit renewal. One named elevated AI operator stages, confirms, activates and controls any requeue locally. No officer may authorize synchronization. Use dedicated server-side credentials only.

## Sequence after separate approval

1. Confirm the master, pin, retry budgets, operator identities and UTC expiry. Provision independent historical sync and retrieval secrets on both laptops through a secure channel. Verify the same manifest bytes out of band.
2. AI operator stages the release. JanSetu admin uses POST `/api/staff/demo-history/releases/control` with action `stage`, release, pin, ticket, `expires_at`, `limits` from the manifest and `ai_confirmed=true` only after actual confirmation.
3. From backend, run `python -m scripts.historical_worker run`. Inspect `python -m scripts.historical_worker status` or admin GET `/api/staff/demo-history/releases/jansetu-demo-v1`. Require exact current indexed membership, no outstanding withdrawals, errors or drift. Acceptance alone is insufficient.
4. JanSetu admin sends `activate` to set the paused pointer. AI operator activates paused. Compare durable pointers, pins and barrier evidence under the ticket. Resume AI and then JanSetu with confirmed evidence. Keep local ranking primary. Only assigned officers may view the separate AI evaluation.

No verified-resolution routes, outbox or secrets participate.
