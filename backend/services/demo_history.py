"""Local demonstration references, never inputs to the verified-resolution outbox."""
import re
from collections import Counter
from heapq import nsmallest

from fastapi import HTTPException
from sqlalchemy import func, or_

from models.category import Category
from models.complaint import Complaint
from models.demo_history import DemoHistory as History
from models.department import Department
from models.staff import Officer
from services.department_ids import DEPARTMENTS
from services.rag_retrieval import query_for
from services.grievance_guard import check_history

STEPS = {
    "strong": "compare_action",
    "caution": "verify_outcome",
    "unsuccessful": "investigate_failure",
    "ai_demo": "human_review",
    "ongoing": "check_progress",
    "submitted": "inspect_problem",
}


def visible(db, actor):
    rows = db.query(History, Category, Department).join(
        Category, Category.category_id == History.category_id).join(
        Department, Department.department_id == History.department_id).filter(
            History.data_origin == "SYNTHETIC_DEMO", History.sensitive.is_(False),
            History.identity_hiding.is_(False), Category.sensitive.is_(False),
            Category.identity_hiding.is_(False),
            Category.responsible_department_id == History.department_id,
            Category.responsible_department == Department.department_name)
    officer = None
    if actor.role != "admin":
        officer = db.query(Officer).filter_by(user_id=actor.user_id).first()
        if (actor.role != "officer" or not officer or officer.department_id not in DEPARTMENTS
                or DEPARTMENTS[officer.department_id][1] != actor.department_id):
            raise HTTPException(403, "Officer department required.")
        rows = rows.filter(History.department_id == officer.department_id)
    return rows, officer


def stats(db, actor):
    rows, _ = visible(db, actor)
    groups = rows.with_entities(History.status, History.classification, func.count()).group_by(
        History.status, History.classification)
    statuses, classes = Counter(), Counter()
    for status, classification, count in groups:
        statuses[status] += count
        classes[classification] += count
    return dict(total=sum(statuses.values()), statuses=statuses, classifications=classes)


def present(row, score=None):
    item, cat, dept = row
    return dict(source=item.data_origin, grievance_id=item.grievance_id,
                problem=item.sanitized_problem, category_id=item.category_id, category=cat.category,
                subcategory=cat.subcategory, department_id=item.department_id,
                department=dept.department_name, status=item.status, action=item.resolution_text,
                feedback=item.citizen_feedback, actor=item.resolution_actor,
                ai_auto_closed=item.ai_auto_closed, submitted_at=item.submission_date,
                resolved_at=item.resolution_date, classification=item.classification,
                next_step=STEPS[item.classification], score=score)


def search(db, actor, q, category_id, department_id, status, limit, offset):
    rows, _ = visible(db, actor)
    if q:
        rows = rows.filter(or_(*(column.icontains(q, autoescape=True) for column in (
            History.grievance_id, History.sanitized_problem, Category.category,
            Category.subcategory, Department.department_name))))
    for column, value in ((History.category_id, category_id), (History.department_id, department_id),
                          (History.status, status)):
        if value:
            rows = rows.filter(column == value)
    return [present(r) for r in rows.order_by(History.grievance_id).offset(offset).limit(limit) if check_history(r[0])]


def tokens(value):
    return set(re.findall(r"[a-z]{3,}", value.lower())) - {
        "the", "near", "location", "area", "and", "has", "for", "are", "was", "been", "from", "with"}


def recommendations(db, actor, cid):
    rows, officer = visible(db, actor)
    case = db.get(Complaint, cid)
    if not case:
        raise HTTPException(404, "Complaint not found.")
    if officer and (case.escalation_level != officer.escalation_level or case.assigned_officer_id != officer.officer_id
                    or case.official_department_id != officer.department_id
                    or case.department_id != actor.department_id):
        raise HTTPException(403, "Assigned officer required.")
    # Share the live eligibility checks only. No calls to verified RAG or its cache.
    query = query_for(db, case)
    if not query:
        return {"method": "local", "status": "excluded", "items": []}
    candidates = rows.filter(History.category_id == query.category_id,
                             History.department_id == query.responsible_department_id)
    # Jaccard over shared routing features and local terms. No citizen text leaves this process.
    current = tokens(case.description or "") | tokens(query.sanitized_problem)
    def rank(row):
        item = row[0]
        prior = tokens(item.sanitized_problem) | tokens(query.sanitized_problem)
        score = (3 + len(current & prior)) / (3 + len(current | prior))
        return -score, -item.submission_date.toordinal(), item.grievance_id

    # Suppress repeated synthetic examples with the same outcome.
    unique = {}
    for row in candidates.yield_per(100):
        h = row[0]
        if not check_history(h):
            continue
        key = (h.sanitized_problem, h.classification, h.status, h.resolution_text, h.citizen_feedback)
        if key not in unique or rank(row) < rank(unique[key]):
            unique[key] = row
    best = nsmallest(5, unique.values(), key=rank)
    return {"method": "local", "status": "ready",
            "items": [present(row, round(-rank(row)[0], 4)) for row in best]}
