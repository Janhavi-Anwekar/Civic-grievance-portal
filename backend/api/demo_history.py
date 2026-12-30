from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import AwareDatetime, BaseModel, Field, StrictBool
from sqlalchemy.orm import Session

from services import historical_release, historical_evaluation, grievance_guard
from api.dependencies import get_current_session_and_user, require_roles, require_roles_with_csrf
from db.session import get_db
from models.demo_history import DemoHistory
from services import demo_history as history
from services.demo_import import import_history


def no_store(response: Response):
    response.headers["Cache-Control"] = "no-store"


router = APIRouter(prefix="/staff/demo-history", tags=["Demo history"], dependencies=[Depends(no_store)])
reader = require_roles("admin", "officer")
manager = require_roles_with_csrf("admin")
Status = Literal["Closed", "Resolved", "In Progress", "Submitted"]


class Item(BaseModel):
    source: Literal["SYNTHETIC_DEMO"]
    grievance_id: str = Field(pattern=r"^GRV-[0-9]{5}$")
    problem: str
    category_id: str
    category: str
    subcategory: str
    department_id: str
    department: str
    status: Status
    action: str | None
    feedback: Literal["Satisfied", "Not satisfied", "Partially satisfied", "No feedback received", "Not yet provided"] | None
    actor: Literal["AI_SYSTEM_DEMO", "HUMAN_OFFICER", "NOT_RESOLVED"]
    ai_auto_closed: bool
    submitted_at: date
    resolved_at: date | None
    classification: Literal["strong", "caution", "unsuccessful", "ai_demo", "ongoing", "submitted"]
    next_step: Literal["compare_action", "verify_outcome", "investigate_failure", "human_review", "check_progress", "inspect_problem"]
    score: float | None = Field(ge=0, le=1, allow_inf_nan=False)


class Recommendations(BaseModel):
    method: Literal["local"]
    status: Literal["ready", "excluded"]
    items: list[Item] = Field(max_length=5)


class Rejection(BaseModel):
    line: int
    reasons: list[str]


class ImportReport(BaseModel):
    total: int
    imported: int
    duplicates: int
    invalid: int
    privacy_excluded: int
    missing_resolution: int
    missing_completed_resolution: int
    reasons: dict[str, int]
    rejected: list[Rejection]


class Statistics(BaseModel):
    total: int
    statuses: dict[str, int]
    classifications: dict[str, int]


@router.post("/import", response_model=ImportReport)
def load(db: Session = Depends(get_db), admin=Depends(manager)):
    try:
        report = ImportReport.model_validate(import_history(db))
    except (ValueError, OSError) as exc:
        raise HTTPException(422, "Reviewed demo file unavailable or changed.") from exc
    db.commit()
    return report


@router.get("/stats", response_model=Statistics)
def stats(db: Session = Depends(get_db), actor=Depends(reader)):
    return history.stats(db, actor)


@router.get("/search", response_model=list[Item])
def search(q: str = Query("", max_length=100), category_id: str | None = None,
           department_id: str | None = None, status: Status | None = None,
           limit: int = Query(20, ge=1, le=100), offset: int = Query(0, ge=0),
           db: Session = Depends(get_db), actor=Depends(reader)):
    return history.search(db, actor, q.strip(), category_id, department_id, status, limit, offset)


@router.get("/cases/{cid}/recommendations", response_model=Recommendations)
def recommend(cid: str, db: Session = Depends(get_db), actor=Depends(reader)):
    return history.recommendations(db, actor, cid)


@router.get("/{grievance_id}", response_model=Item)
def detail(grievance_id: str, db: Session = Depends(get_db), actor=Depends(reader)):
    rows, _ = history.visible(db, actor)
    row = rows.filter(DemoHistory.grievance_id == grievance_id).first()
    if not row or not grievance_guard.check_history(row[0]):
        raise HTTPException(404, "Demo record not found.")
    return history.present(row)


class RetryLimits(BaseModel, extra="forbid"):
    attempts: int = Field(strict=True, ge=1, le=100)
    seconds: int = Field(strict=True, ge=1, le=86400)
    resets: int = Field(strict=True, ge=0, le=20)


class ReleaseAction(BaseModel, extra="forbid"):
    action: Literal["stage", "renew", "revoke", "pause", "drain", "retire", "activate", "resume", "recheck"]
    release: str = Field(pattern=r"^[a-z0-9][a-z0-9._-]{0,63}$")
    pin: str = Field(pattern=r"^[0-9a-f]{64}$")
    ticket: str = Field(pattern=r"^[a-zA-Z0-9._-]{1,100}$")
    expires_at: AwareDatetime | None = None
    limits: RetryLimits | None = None
    ai_confirmed: StrictBool = False


@router.post("/releases/control")
def change_release(data: ReleaseAction, db: Session = Depends(get_db), admin=Depends(manager)):
    if data.action == "stage" and data.limits is None:
        raise HTTPException(422, "Approved retry limits required")
    try:
        return historical_release.control(db, admin, data)
    except (OSError, ValueError) as exc:
        raise HTTPException(409, "Historical snapshot unavailable or changed") from exc


@router.get("/releases/{release}")
def release_state(release: str, db: Session = Depends(get_db), admin=Depends(require_roles("admin"))):
    return historical_release.release_status(db, release)


class HistoricalEvaluation(BaseModel):
    method: Literal["historical"]
    status: Literal["ready", "excluded", "unavailable"]
    items: list[Item] = Field(max_length=historical_evaluation.DISPLAY_LIMIT)


@router.get("/cases/{cid}/historical-evaluation", response_model=HistoricalEvaluation)
def evaluate_case(cid: str, db: Session = Depends(get_db),
                  pair=Depends(get_current_session_and_user), officer=Depends(require_roles("officer"))):
    return historical_evaluation.evaluate(db, pair[0].session_id, officer.user_id, cid)
