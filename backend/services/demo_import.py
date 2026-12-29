"""Import only the reviewed, bundled demo release. No uploads or network requests."""
import csv
import hashlib
import io
import re
from collections import Counter
from datetime import datetime
from pathlib import Path

from sqlalchemy.dialects.postgresql import insert

from models.category import Category
from models.department import Department
from models.demo_history import DemoHistory

SOURCE = Path(__file__).resolve().parents[2] / "data" / "mock_grievance_history.csv"
# Reviewed synthetic text templates. New releases must undergo privacy review first.
RELEASE = "9905f710bdf8033cd9f88d14a93566f937c3b04da63ac8d9c04b1aa97c9f1d67"
COLUMNS = set(DemoHistory.__table__.columns.keys()) - {
    "imported_at", "classification", "sanitized_problem"
} | {"category", "subcategory"}
FINAL = {"Resolved", "Closed"}
FEEDBACK = {"Satisfied", "Partially satisfied", "Not satisfied", "No feedback received", "Not yet provided", ""}
MISSING = {"", "-", "n/a", "none", "null", "pending", "done", "resolved", "closed", "not provided"}


def parse(raw):
    stream = io.StringIO(raw.decode("utf-8-sig"), newline="")
    dialect = csv.Sniffer().sniff(stream.readline(), delimiters="\t,;")
    stream.seek(0)
    rows = csv.DictReader(stream, dialect=dialect, strict=True)
    if set(rows.fieldnames or []) != COLUMNS or len(rows.fieldnames) != len(COLUMNS):
        raise ValueError("Invalid historical dataset columns")
    return list(rows)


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


def validate(row, masters):
    errors = []
    cat, department = masters.get(row.get("category_id"), (None, None))
    private = (any(str(row.get(k)).strip().upper() == "TRUE" for k in ("sensitive", "identity_hiding"))
               or bool(cat and (cat.sensitive or cat.identity_hiding)))
    if None in row or any(row.get(k) is None for k in COLUMNS):
        return None, private, ["columns"]
    data = {k: v.strip() for k, v in row.items()}
    if not re.fullmatch(r"GRV-[0-9]{5}", data["grievance_id"]):
        errors.append("grievance_id")
    if data["data_origin"] != "SYNTHETIC_DEMO":
        errors.append("source")
    if not cat or (data.pop("category"), data.pop("subcategory")) != (cat.category, cat.subcategory):
        errors.append("category")
    if (not department or department.department_id != data["department_id"]
            or department.department_name != cat.responsible_department):
        errors.append("department")
    for k in ("ai_auto_closed", "sensitive", "identity_hiding"):
        if data[k].upper() not in ("TRUE", "FALSE"):
            errors.append(k)
        data[k] = data[k].upper() == "TRUE"
    if not data["complaint_text"] or not all(0 < len(data[k]) <= n for k, n in (
            ("broad_location_locality", 150), ("broad_location_taluka", 100))):
        errors.append("problem_or_location")
    if data["priority"] not in ("LOW", "MEDIUM", "HIGH", "CRITICAL"):
        errors.append("priority")
    try:
        data["sla_days"] = int(data["sla_days"])
        if not 0 < data["sla_days"] <= 3650:
            raise ValueError
    except ValueError:
        errors.append("sla")
    status, action = data["status"], data["resolution_text"]
    actor, auto = data["resolution_actor"], data["ai_auto_closed"]
    feedback = data["citizen_feedback"]
    if status not in FINAL | {"In Progress", "Submitted"}:
        errors.append("status")
    if feedback not in FEEDBACK:
        errors.append("feedback")
    if status in FINAL:
        if actor not in ("HUMAN_OFFICER", "AI_SYSTEM_DEMO"):
            errors.append("actor")
        if action.lower() in MISSING or len(re.findall(r"[a-zA-Z]+", action)) < 3:
            errors.append("resolution_text")
    elif (auto or actor != "NOT_RESOLVED" or data["resolution_date"]
          or (status == "Submitted" and action)):
        errors.append("open_case")
    try:
        data["submission_date"] = datetime.strptime(data["submission_date"], "%m/%d/%Y").date()
        if status in FINAL:
            data["resolution_date"] = datetime.strptime(data["resolution_date"], "%m/%d/%Y").date()
            if data["resolution_date"] < data["submission_date"]:
                raise ValueError
        else:
            data["resolution_date"] = None
    except ValueError:
        errors.append("dates")
    if errors or private:
        return None, private, errors
    data["sanitized_problem"] = data["complaint_text"].replace(
        data["broad_location_locality"], "[location]").replace(data["broad_location_taluka"], "[area]")
    data["classification"] = classify(status, actor, auto, feedback, action)
    data["resolution_text"] = action or None
    data["citizen_feedback"] = feedback or None
    return data, False, []


def import_history(db):
    raw = SOURCE.read_bytes()
    if hashlib.sha256(raw).hexdigest() != RELEASE:
        raise ValueError("Unreviewed historical dataset")
    rows = parse(raw)
    masters = {c.category_id: (c, d) for c, d in db.query(Category, Department).join(
        Department, Department.department_id == Category.responsible_department_id)}
    report = dict(total=len(rows), imported=0, duplicates=0, invalid=0, privacy_excluded=0,
                  missing_resolution=0, missing_completed_resolution=0, reasons=Counter(), rejected=[])
    valid, seen = [], set()
    for line, row in enumerate(rows, 2):
        data, private, errors = validate(row, masters)
        if (row.get("resolution_text") or "").strip().lower() in MISSING:
            report["missing_resolution"] += 1
            report["missing_completed_resolution"] += int(row.get("status") in FINAL)
        if private or errors:
            report["privacy_excluded" if private else "invalid"] += 1
            reasons = (["privacy"] if private else []) + errors
            report["reasons"].update(reasons)
            report["rejected"].append({"line": line, "reasons": reasons})
        elif data["grievance_id"] in seen:
            report["duplicates"] += 1
        else:
            seen.add(data["grievance_id"])
            valid.append(data)
    for start in range(0, len(valid), 250):
        batch = valid[start:start+250]
        statement = insert(DemoHistory).values(batch).on_conflict_do_nothing(
            index_elements=["grievance_id"]).returning(DemoHistory.grievance_id)
        count = len(db.execute(statement).all())
        report["imported"] += count
        report["duplicates"] += len(batch) - count
    return report
