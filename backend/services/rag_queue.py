"""Transactional projection of Phase 1 approvals into immutable wire fields."""
import json
from datetime import timezone

from sqlalchemy import text

from models.category import Category
from models.complaint import Complaint
from models.department import Department
from services.department_ids import DEPARTMENTS
from services.resolutions import approved_text, latest


def snapshot(db, case):
    approved = approved_text(db, case)
    if not approved:
        return None
    category = db.get(Category, case.category_id)
    department = db.get(Department, case.official_department_id)
    mapping = DEPARTMENTS.get(case.official_department_id)
    if (not mapping or mapping != (department.department_name, case.department_id)
            or department.department_name != category.responsible_department
            or (case.category, case.subcategory) != (category.category, category.subcategory)):
        return None
    row = latest(db, case)
    return dict(category_id=category.category_id, category=category.category,
                subcategory=category.subcategory, responsible_department_id=department.department_id,
                sanitized_problem=approved["problem"], sanitized_resolution=approved["resolution"],
                language="en", resolved_at=row.resolved_at.astimezone(timezone.utc).isoformat(),
                verified_at=row.verified_at.astimezone(timezone.utc).isoformat())


def project(db, cid):
    # Triggers have already recorded any required tombstone in this transaction.
    doc = db.execute(text("""
        SELECT document_id FROM rag_documents WHERE complaint_id=:cid AND dirty FOR UPDATE
    """), dict(cid=cid)).scalar()
    if not doc:
        return
    db.expire_all()
    case = db.get(Complaint, cid)
    fields = snapshot(db, case) if case else None
    if fields:
        db.execute(text("""
            WITH next AS (
                UPDATE rag_documents SET published=true, dirty=false, version=version+1
                WHERE document_id=:doc RETURNING version
            )
            INSERT INTO rag_outbox(document_id,document_version,operation,fields)
            SELECT :doc, version, 'upsert', CAST(:fields AS jsonb) FROM next
        """), dict(doc=doc, fields=json.dumps(fields)))
    else:
        db.execute(text("UPDATE rag_documents SET dirty=false WHERE document_id=:doc"), dict(doc=doc))


def reconcile(factory):
    # Historical backfill and changes outside normal staff workflows.
    with factory.begin() as db:
        ids = db.execute(text("""
            SELECT complaint_id FROM rag_documents WHERE dirty
            ORDER BY complaint_id LIMIT 100 FOR UPDATE SKIP LOCKED
        """)).scalars().all()
        for cid in ids:
            project(db, cid)
        return len(ids)

