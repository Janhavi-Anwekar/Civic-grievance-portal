# Synthetic history integration proposal

Pending agreement with GrievanceAI. No remote client, collection, authentication
scheme or route is configured by JanSetu for this dataset. Do not use the
verified resolution ingestion or retrieval interfaces.

## Local operation

Apply Alembic revision 0011_demo_history. POST /api/staff/demo-history/import
as an administrator with session and CSRF protection. No request body. The
server reads only data/mock_grievance_history.csv. Review sanitized templates,
actions, privacy flags and metadata before pinning another release digest.
Existing IDs are skipped, never overwritten. Track the import report for
conflicts. Privacy exclusions take precedence over invalid rows, with all
reasons retained per rejected source line. Missing resolution counts overlap
other totals. The approved file is required on the backend for reimports.

An assigned officer opening an eligible case sees up to five examples in the
same category and department. Ranking uses the Jaccard overlap of English
terms from the two descriptions, the shared category template and three
shared classification features (category, subcategory, department).
Dates and grievance IDs break ties. Status and feedback determine how to use
a match, never its similarity. Only the backend compares local complaint
words. Multilingual semantic ranking is deferred.

## Proposed exchange for review

Isolate a new collection with its own authorization scope, source tag and
document namespace. Require the AI server to reject requests for other
collections. Use an ingestion batch like this example (illustrative only).

~~~json
{
  "source": "SYNTHETIC_DEMO",
  "records": [{
    "grievance_id": "GRV-00000",
    "category_id": "C003",
    "department_id": "D002",
    "problem": "Water is leaking continuously from a pipeline near [location]."
  }]
}
~~~

Index only the sanitized problem and routing identifiers. Keep actions,
feedback, dates, location metadata, actors and classifications in PostgreSQL.
Agree on dataset version, idempotent upserts, acknowledgement per source ID,
deletion of withdrawn rows and how to handle a changed privacy flag.

Proposed retrieval body and response, subject to AI-side agreement:

~~~json
{
  "source": "SYNTHETIC_DEMO",
  "category_id": "C003",
  "department_id": "D002",
  "sanitized_problem": "Water pipeline leak",
  "limit": 5
}
~~~

~~~json
{
  "source": "SYNTHETIC_DEMO",
  "matches": [{"grievance_id": "GRV-00000", "score": 0.83}]
}
~~~

Use the backend's fixed problem template for retrieval. Do not send any raw
citizen input, local term set, location, officer notes or complaint identifier.
Resolve returned IDs against the live local department, category and privacy
filters before rendering. Reject wrong sources, mismatched versions and
unknown IDs. Confirm score scale, timeouts, response limits, request
correlation, routes and credentials before enabling any network calls.
