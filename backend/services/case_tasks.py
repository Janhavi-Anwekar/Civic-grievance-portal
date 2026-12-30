"""All task mutations serialize on the same complaint lock as status updates."""
from collections import defaultdict
from datetime import datetime, timezone
from typing import Literal

from fastapi import HTTPException
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from models.case_task import Dependency, Task, TaskEvent
from models.complaint import Complaint
from models.staff import Activity, Officer, Staff
from models.user import User
from services.cases import locked_case
from services.staff import DEPARTMENTS, log


class NewTask(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    title: str = Field(min_length=3, max_length=240)
    deadline: AwareDatetime
    employee: str
    prerequisites: list[int] = Field(default_factory=list, max_length=100)


class Change(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    revision: int
    action: Literal["start", "complete", "transfer", "retain"]
    employee: str | None = None
    note: str = Field(min_length=3, max_length=500)


def unfinished(db):
    return db.query(Dependency).join(Task, Task.id == Dependency.prerequisite).filter(Task.status != "completed")


def visible(db, actor):
    rows = db.query(Task, Staff.employee_id).join(Officer, Task.owner == Officer.officer_id).join(
        Staff, Staff.user_id == Officer.user_id)
    admin = actor.role == "admin"
    if not admin:
        rows = rows.filter(Officer.user_id == actor.user_id, Task.department == Officer.department_id)
    rows = rows.order_by(Task.deadline, Task.id).all()
    ids = [task.id for task, _ in rows]
    waiting, history = defaultdict(list), defaultdict(list)
    for dep in unfinished(db).filter(Dependency.task_id.in_(ids)):
        waiting[dep.task_id].append(dep.prerequisite)
    # Include earlier stages without disclosing other officers or their work.
    stages = {}
    parents = defaultdict(list)
    for edge in db.query(Dependency).filter(Dependency.complaint_id.in_(
            {task.complaint_id for task, _ in rows})).order_by(Dependency.task_id):
        parents[edge.task_id].append(edge.prerequisite)
        stages[edge.task_id] = max(stages.get(edge.task_id, 1), stages.get(edge.prerequisite, 1) + 1)
    leads = dict(db.query(Complaint.complaint_id, Complaint.official_department_id).filter(
        Complaint.complaint_id.in_({task.complaint_id for task, _ in rows})).all())
    if admin:
        for a in db.query(Activity).filter(Activity.employee_id == "SYSTEM", Activity.action == "auto_task",
                                           Activity.previous.in_([str(i) for i in ids])):
            department, _, employee = a.current.partition(" ")
            history[int(a.previous)].append(dict(actor="SYSTEM", action="created", department=department,
                                                  employee=employee, note="", at=a.created_at))
        for e in db.query(TaskEvent).filter(TaskEvent.task_id.in_(ids)).order_by(TaskEvent.id):
            history[e.task_id].append(dict(actor=e.actor, action=e.action, department=e.department,
                                           employee=e.employee, note=e.note, at=e.created_at))
    return [dict(id=t.id, cid=t.complaint_id, title=t.title, employee=employee, department=t.department,
                 primary=t.department == leads[t.complaint_id] if leads[t.complaint_id] else None,
                 sequence=stages.get(t.id, 1), prerequisites=parents[t.id],
                 deadline=t.deadline, revision=t.revision, waiting=waiting[t.id], escalated=t.escalated,
                 status="blocked" if waiting[t.id] else t.status, history=history[t.id])
            for t, employee in rows]


def target(db, employee):
    account = db.query(Staff).filter_by(employee_id=employee).with_for_update().first()
    if account and not account.activation_hash:
        officer = db.query(Officer).filter_by(user_id=account.user_id).with_for_update().first()
        if officer and officer.department_id in DEPARTMENTS and db.get(User, account.user_id).is_active:
            return officer
    raise HTTPException(409, "Officer unavailable.")


def open_case(db, actor, cid):
    case = locked_case(db, cid, actor)
    if case.status in ("closed", "resolved", "rejected"):
        raise HTTPException(409, "Complaint unavailable.")


def record(db, actor, task, action, owner, note):
    employee = owner.account.employee_id
    department = owner.department_id if action == "escalated" else task.department
    db.add(TaskEvent(task_id=task.id, actor=db.get(Staff, actor.user_id).employee_id, action=action,
                     department=department, employee=employee, note=note))
    log(db, actor, "task_" + action, task.complaint_id, str(task.id), department + " " + employee)
    db.commit()
    return {"id": task.id, "escalated": task.escalated}


def create(db, actor, cid, data):
    owner = target(db, data.employee)
    open_case(db, actor, cid)
    if data.deadline <= datetime.now(timezone.utc):
        raise HTTPException(422, "Deadline must be in the future.")
    # Only earlier tasks on this case can be prerequisites. Edges cannot form cycles.
    count = db.query(Task).filter(Task.complaint_id == cid, Task.id.in_(data.prerequisites)).count()
    if count != len(data.prerequisites):
        raise HTTPException(422, "Invalid dependencies.")
    task = Task(complaint_id=cid, title=data.title, owner=owner.officer_id,
                department=owner.department_id, deadline=data.deadline)
    db.add(task)
    db.flush()
    for other in data.prerequisites:
        db.add(Dependency(task_id=task.id, prerequisite=other, complaint_id=cid))
    return record(db, actor, task, "created", owner, "")


def change(db, actor, cid, tid, data):
    action = data.action
    if actor.role != "admin" and action in ("transfer", "retain"):
        raise HTTPException(403, "Administrator required.")
    owner = target(db, data.employee) if action == "transfer" else None
    if actor.role == "officer":
        owner = db.query(Officer).filter_by(user_id=actor.user_id).with_for_update().first()
        if not owner:
            raise HTTPException(403, "Officer required.")
    # Secondary task ownership never grants access to the parent case.
    case = db.query(Complaint).filter_by(complaint_id=cid).with_for_update().first()
    task = db.query(Task).filter_by(complaint_id=cid, id=tid).first()
    if not case or not task or (actor.role == "officer" and (
            task.owner != owner.officer_id or task.department != owner.department_id)):
        raise HTTPException(404, "Task unavailable.")
    if (case.status in ("closed", "resolved", "rejected") or task.status == "completed"
            or task.revision != data.revision or task.escalated != (action == "retain")):
        raise HTTPException(409, "Refresh the task list.")
    if action == "transfer":
        if task.owner == owner.officer_id:
            raise HTTPException(409, "Already assigned.")
        # An assignment or a new transfer reason is not progress. Only a recorded
        # work milestone starts a new sequence of department visits.
        initial = db.query(Activity).filter_by(action="auto_task", employee_id="SYSTEM",
            complaint_id=cid, previous=str(tid)).first()
        visited = set()
        for event in db.query(TaskEvent).filter_by(task_id=tid).order_by(TaskEvent.id.desc()):
            if event.action != "escalated":
                visited.add(event.department)
            if event.action == "start":
                break
        else:
            if initial:
                visited.add(initial.current.split()[0])
        if task.department != owner.department_id and owner.department_id in visited:
            task.escalated = True
            action = "escalated"  # Record attempted target, retain actual owner.
        else:
            task.department, task.owner = owner.department_id, owner.officer_id
    elif action == "retain":
        task.escalated = False
    else:
        if unfinished(db).filter(Dependency.task_id == tid).first():
            raise HTTPException(409, "Prerequisites incomplete.")
        if action == "start" and task.status != "ready":
            raise HTTPException(409, "Already started.")
        task.status = "completed" if action == "complete" else "in_progress"
    task.revision += 1
    return record(db, actor, task, action, owner or db.get(Officer, task.owner), data.note)
