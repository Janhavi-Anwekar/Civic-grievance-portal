# Incident matching in CivicResolve

## What runs

Both citizen submission paths save a separate incident membership with the complaint, after guest OTP verification where applicable. The server schedules matching after commit. Each membership has a unique complaint ID and begins with its own UUID. Linking changes only the membership. Status, tracking, assignment, resolution, personal details and timestamps remain complaint-specific.

A common incident is the set of memberships with one UUID. The staff API derives the common description, area where available, category and department from the earliest visible case, the earliest known or estimated occurrence and whether any case is active. A transfer changes visibility. The original complaint remains the source for the location and description. No incident IDs or other citizens' complaint IDs are added to citizen responses.

Use the normal registration flow with a map pin and optional occurrence details in IST. Manual addresses remain supported. The selected point is rounded to four decimals. Editing the address outside the picker removes its pin. The optional infrastructure ID is for an asset such as a feeder, never an account number. If omitted, no infrastructure relationship is inferred.

## Deployment and recovery

Revision `0017_incidents` adds `incident_members` and `incident_decisions`. Existing complaint rows are untouched. An older open report can acquire a membership when a compatible new report is checked. No mass backfill. A retry of the original submission cannot create a second membership. From the backend directory run `.\\.venv\\Scripts\\python.exe -m scripts.incident_retry` to check up to 250 committed pending reports after an interruption. Run again if pending reports remain. Officer decisions are never replayed.

The matching transaction serializes by department with a PostgreSQL advisory lock after network work. The pending state is rechecked under a row lock. Matching considers active reports in the same official department and category. Sensitive, identity-hidden, unverified department combinations and pending transfers are excluded. An uncategorized report can participate if routed to D005 and locally recognized as a power outage. The current master has no dedicated outage category. Existing historical and verified-resolution indexes are not queried or changed.

## Embedding connection

The existing model is `qwen3-embedding:0.6b`. The historical retrieval endpoint only returns historical references. Its credentials must not be used for incidents. The hotspot endpoint is advisory and cannot authorize automatic linking.

If the operator provides an authenticated Ollama-compatible embedding URL, configure `CIVIC_API_INCIDENT_EMBEDDING_URL` as the full trusted POST endpoint, and `CIVIC_API_INCIDENT_EMBEDDING_KEY` for Bearer authentication. Use a protected network or local tunnel. Never expose raw Ollama publicly. Restart the backend. The protocol sends JSON with `model` and a single `input` string. It requires the matching `model` and `embeddings` containing one finite nonzero 1024-dimensional vector. No raw complaints, contact details, arbitrary identifiers, pins or addresses are sent. A closed multilingual problem vocabulary limits coverage and keeps only approved terms. Vectors are normalized and stored in PostgreSQL. The 512-entry cache covers repeated inputs. No model downloads, new inference process or ChromaDB collection.

With no configured URL, failed inference, or missing vectors, the panel explicitly reports local concept or category comparison. Local patterns cover electricity loss, streetlights, electrical hazards and pipeline leakage in selected English, Hindi, Marathi and transliterated expressions. They cannot match arbitrary paraphrases reliably. Enabling the endpoint later does not regenerate old vectors automatically.

## Scoring and calibration

These are conservative prototype defaults, not measured probabilities. All settings below use the `CIVIC_API_` prefix.

| Setting | Default | Reason |
|---|---:|---|
| INCIDENT_RADIUS_M | 150 | A short local street segment allowing for four-decimal map rounding |
| INCIDENT_WINDOW_MINUTES | 180 | Short outage window, excluding next-day repeats |
| INCIDENT_SEMANTIC_FLOOR | 0.78 | Require independent problem agreement before automatic linking |
| INCIDENT_AUTO_SCORE | 0.86 | Reserve automatic linking for strong combined evidence |
| INCIDENT_REVIEW_SCORE | 0.60 | Keep incomplete evidence available for review |

Score = 45% problem + 30% place + 25% time. A matching infrastructure ID adds 5% of the remaining gap to 1. Problem similarity is nonnegative cosine or a local concept match (0.91), with category-only evidence (0.68) limited to review. Known contradictory concepts and semantic scores below 0.50 are excluded. Map contribution declines linearly from 1 to 0.6 at the radius. Without pins compare normalized addresses, city, ward, locality and shared landmark terms. Exact written address contributes 0.79, locality 0.58, partial overlap 0.50 and matching asset alone 0.55. Missing coordinates require both an exact written site and matching asset for automatic linking.

Time declines linearly from 1 to 0.5 at the window. Reported start takes precedence. Simple numeric durations or AM/PM mentions give an approximate start (0.93 multiplier). Submission time alone (0.6 multiplier) always requires review. Outside the radius or window, conflicting asset IDs, and contradictory written city/ward without pins exclude matches. The least compatible active member governs each candidate group. Multiple eligible groups force review of the top candidate. High scores are insufficient without independent time and place evidence.

Tune on labelled local pairs including similar but distinct incidents. Track false links and missed duplicates by language, department, pin availability and incident-time source. Increase the automatic threshold first if false links occur. Keep the review threshold below the automatic threshold. Rerun the synthetic tests and sample officer decisions before deploying changes.

## Staff endpoints

- GET `/api/staff/cases/{cid}/incident` returns scoped IDs, status, timing, evidence, candidate and history.
- POST the same URL with `action` (link, dismiss or separate), `incident`, `candidate` and `revision` from the read response. Session authentication, CSRF, assignment and scope checks apply. Refresh after a 409.

An assigned officer reviews the incident panel under complaint details. A pending match is separate until accepted. Separating a complaint assigns it a new UUID and retains the audit history. Group resolution remains a distinct, explicit confirmation subject to existing ownership, status and work-completion rules.

## Verification

Run `python -m tests.incident_checks` only on an empty, migrated local database ending in `_incident_test` with development OTP and external services disabled. A/F exercise 100 reports with ten workers. B uses two pins about 50 m apart. C/D/E cover a day gap, distant areas and missing coordinates. Additional checks cover stale decisions, access, conflicting feeders, provider failure and a simulated vector response. Live model accuracy needs independent validation on the operator's endpoint.
