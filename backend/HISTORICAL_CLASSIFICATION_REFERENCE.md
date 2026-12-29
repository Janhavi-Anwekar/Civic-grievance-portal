# JanSetu historical recommendation classification

Source: [services/demo_import.py](services/demo_import.py), lines 37–51. The importer classifies synthetic reference records. These labels do not verify an actual resolution or authorize closing a complaint.

## Original function

```python
def classify(status, actor, auto, feedback, action):
    if status == "Submitted":
        return "submitted"
    if status == "In Progress":
        return "ongoing"
    if feedback == "Not satisfied":
        return "unsuccessful"
    if auto or actor == "AI_SYSTEM_DEMO":
        return "ai_demo"
    # Referrals and work orders do not establish that work was performed.
    performed = re.search(r"\b(check recorded|maintenance action recorded|repaired|replaced|cleared|restored|cleaned)\b",
                          action, re.I)
    if actor == "HUMAN_OFFICER" and feedback == "Satisfied" and performed:
        return "strong"
    return "caution"
```

## Six return values in evaluation order

The first matching rule wins. The conditions below assume the row passed `validate(row, masters)`.

| Order | Exact value | Condition |
|---|---|---|
| 1 | `submitted` | Status is `Submitted`. Feedback cannot override this result. |
| 2 | `ongoing` | Status is `In Progress`, with or without documented progress. |
| 3 | `unsuccessful` | Feedback is `Not satisfied`. This takes precedence even for AI-generated or auto-closed records. |
| 4 | `ai_demo` | The auto-closed flag is true or the actor is `AI_SYSTEM_DEMO`, and no earlier rule matched. |
| 5 | `strong` | The actor is `HUMAN_OFFICER`, feedback is `Satisfied`, and the action matches the regular expression. The auto-closed flag must be false to reach this branch. |
| 6 | `caution` | All remaining cases, including human cases with partial or missing feedback, or satisfied feedback without a matching action. |

## Dependencies and validation

The only direct dependency of `classify` is Python's `re` module. The following constants belong to the importer's validation step.

```python
import re

FINAL = {"Resolved", "Closed"}
FEEDBACK = {"Satisfied", "Partially satisfied", "Not satisfied", "No feedback received", "Not yet provided", ""}
MISSING = {"", "-", "n/a", "none", "null", "pending", "done", "resolved", "closed", "not provided"}
```

The call chain is `import_history(db)` → `validate(row, masters)` → `classify(status, actor, auto, feedback, action)`. Validation trims input strings before passing these five arguments.

| Argument | CSV field |
|---|---|
| `status` | `status` |
| `actor` | `resolution_actor` |
| `auto` | `ai_auto_closed`, parsed as a Boolean from TRUE or FALSE, ignoring case |
| `feedback` | `citizen_feedback` |
| `action` | `resolution_text` |

- Validation excludes invalid rows and records flagged sensitive or identity-hidden by the row or category master. It checks synthetic origin, category, department, dates and required metadata before classification.
- Only `Resolved` and `Closed` can reach rules 3–6 through the importer. The function itself only tests the two open statuses. Final records require a human or demo AI actor, a valid resolution date on or after submission, and action text outside `MISSING` with at least three sequences of ASCII letters.
- Open records require `NOT_RESOLVED`, a false auto-closed flag and no resolution date. Submitted records also require empty action text. Empty action and feedback strings become null after classification.
- Status, feedback and actor comparisons are case-sensitive. The action search is case-insensitive and uses word boundaries. It looks for any listed phrase anywhere in the action. It does not interpret negation or independently establish completion. For example, “not repaired yet” still matches `repaired`.
