"""Assign a new complaint inside the transaction that creates it."""
from datetime import datetime, timezone

from sqlalchemy import func

from models.complaint import Complaint
from models.category import Category
from models.case_task import Task, Dependency
from services.coordination import PrimaryOnly, read_plan
from services.department_ids import DEPARTMENTS
from models.department import Department
from models.staff import Activity, Officer, Staff
from models.user import User
from services import escalation, grievance_guard

SYSTEM_ACTIONS = ("auto_task", "coordination_review", "auto_assigned", "assignment_waiting", "escalation_assigned", "escalation_waiting")


def destination(department, employee=None):
    return f"{department or '-'} {employee or '-'}"


def choose(db, department, slug):
    eligible = db.query(Officer, Staff.employee_id).join(
        Staff, Staff.user_id == Officer.user_id
    ).join(User, User.user_id == Officer.user_id).filter(
        Officer.department_id == department, Officer.escalation_level == 0,
        User.department_id == slug, User.role == "officer",
        User.is_registered_account.is_(True), User.is_active.is_(True),
        Staff.activation_hash.is_(None), Staff.mfa_secret.isnot(None), Staff.mfa_secret != "",
    ).order_by(Staff.employee_id)

    # Staff management locks the account before changing department, rank or MFA.
    # Read eligibility again after waiting on any changes in progress.
    locked = eligible.with_for_update(of=Staff).all()
    if not locked:
        return None
    team = eligible.filter(Officer.officer_id.in_([o.officer_id for o, _ in locked])).all()
    if not team:
        return None
    loads = dict(db.query(Complaint.assigned_officer_id, func.count()).filter(
        Complaint.assigned_officer_id.in_([o.officer_id for o, _ in team]),
        Complaint.status.notin_(escalation.TERMINAL)
    ).group_by(Complaint.assigned_officer_id).all())

    # Count open supporting work without counting a primary case twice.
    extra = db.query(Task.owner, func.count()).join(
        Complaint, Complaint.complaint_id == Task.complaint_id
    ).filter(Task.owner.in_([o.officer_id for o, _ in team]), Task.status != "completed",
             Complaint.assigned_officer_id.is_distinct_from(Task.owner)).group_by(Task.owner)
    for owner, count in extra:
        loads[owner] = loads.get(owner, 0) + count

    # Only automatic assignments advance the persistent, per-department cursor.
    last = db.query(Activity.current).filter(
        Activity.employee_id == "SYSTEM", Activity.action.in_(("auto_assigned", "auto_task")),
        Activity.current.startswith(department + " ")
    ).order_by(Activity.id.desc()).limit(1).scalar()
    previous = last.partition(" ")[2] if last else ""
    return min(team, key=lambda pair: (
        loads.get(pair[0].officer_id, 0), pair[1] <= previous, pair[1]))


def review(db, case, department):
    case.needs_intervention = True
    db.add(Activity(employee_id="SYSTEM", complaint_id=case.complaint_id,
                    action="coordination_review", current=destination(department)))


def automatic(db, case, token=None, *, filtered=False):
    department = case.official_department_id
    plan = read_plan(token, case)
    if plan is False:
        return review(db, case, department)
    if not department or not case.department_id:
        return _record(db, case, None)
    codes = [department]
    pending = []
    if isinstance(plan, PrimaryOnly):
        category = db.get(Category, case.category_id)
        if (filtered or not category or category.sensitive or category.identity_hiding
                or category.responsible_department_id != department
                or DEPARTMENTS.get(department) != (category.responsible_department, case.department_id)
                or (category.category, category.subcategory) != (case.category, case.subcategory)
                or category.category.casefold() != plan.category.strip().casefold()
                or category.subcategory.casefold() != plan.subcategory.strip().casefold()):
            return review(db, case, department)
        pending.append((department, plan.reason))
        plan = None
    if plan:
        category = db.get(Category, case.category_id)
        if not category or category.sensitive or category.identity_hiding:
            return review(db, case, department)
        for item in plan.tasks:
            for text in (item.task_title, item.task_description):
                if (grievance_guard.redact(text, case.user) != text or
                        (case.location_address and case.location_address.casefold() in text.casefold())):
                    return review(db, case, department)
        codes.extend(plan.supporting_department_ids)

    # Lock in the same order even for opposite primary/supporting routes.
    # NO KEY UPDATE remains compatible with complaint FK inserts.
    departments = db.query(Department).filter(Department.department_id.in_(codes)).order_by(
        Department.department_id).with_for_update(key_share=True).all()
    if len(departments) != len(codes):
        return review(db, case, department)
    owners = {}
    for row in departments:
        code = row.department_id
        if (plan or pending) and DEPARTMENTS[code][0] != row.department_name:
            return review(db, case, code)
        slug = case.department_id if code == department else DEPARTMENTS[code][1]
        owners[code] = choose(db, code, slug)
        if not owners[code]:
            if plan and code != department and not filtered and any(
                    t.role == "primary" and not t.depends_on for t in plan.tasks):
                pending.append((code, "support_unstaffed"))
                continue
            if plan or pending:
                return review(db, case, code)
            return _record(db, case, None)

    officer, employee = owners[department]
    now = datetime.now(timezone.utc)
    escalation.assign(db, case, officer, now)
    case.assigned_officer_id = officer.officer_id
    case.assigned_at = now
    case.status = "assigned"
    _record(db, case, employee)
    for code, reason in pending:
        db.add(Activity(employee_id="SYSTEM", complaint_id=case.complaint_id,
                        action="coordination_review", previous=reason, current=destination(code)))
    db.flush()
    if not plan:
        return

    ids = {}
    for item in plan.tasks:
        if not owners[item.department_id] or any(dep not in ids for dep in item.depends_on):
            if owners[item.department_id]:
                db.add(Activity(employee_id="SYSTEM", complaint_id=case.complaint_id,
                                action="coordination_review", previous="waiting_dependency",
                                current=destination(item.department_id)))
            continue
        owner, employee = owners[item.department_id]
        # The existing task board has a single short work-instruction field.
        title = item.task_title
        combined = f"{title} — {item.task_description}"
        if len(combined) <= 240 and title != item.task_description:
            title = combined
        task = Task(complaint_id=case.complaint_id, department=item.department_id,
                    owner=owner.officer_id, title=title, deadline=case.service_due_at)
        db.add(task)
        db.flush()
        ids[item.task_key] = task.id
        for dep in item.depends_on:
            db.add(Dependency(complaint_id=case.complaint_id, task_id=task.id, prerequisite=ids[dep]))
        # TaskEvent.actor is a real staff FK. System actions belong to the system log.
        db.add(Activity(employee_id="SYSTEM", complaint_id=case.complaint_id,
                        action="auto_task", previous=str(task.id),
                        current=destination(item.department_id, employee)))
    db.flush()


def _record(db, case, employee):
    db.add(Activity(employee_id="SYSTEM", complaint_id=case.complaint_id,
                    action="auto_assigned" if employee else "assignment_waiting",
                    current=destination(case.official_department_id, employee)))
