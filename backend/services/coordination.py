"""Validate upstream coordination before passing it through the citizen review form."""
import base64
import hashlib
import json
import re
from typing import Literal

from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from config.settings import get_settings
from services import grievance_guard as guard
from services.department_ids import DEPARTMENTS


class Work(BaseModel):
    model_config = ConfigDict(strict=True, str_strip_whitespace=True, extra="forbid")
    task_key: str = Field(pattern=r"^[A-Za-z0-9_-]{1,32}$")
    department_id: str
    department_name: str
    role: Literal["primary", "supporting"]
    sequence: int = Field(ge=1, le=20)
    task_title: str = Field(min_length=3, max_length=240)
    task_description: str = Field(min_length=3, max_length=1000)
    depends_on: list[str] = Field(max_length=19)
    confidence: float = Field(ge=0.8, le=1)


class Plan(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    schema_version: Literal["1.0"]
    classification_type: Literal["single_department", "multi_department"]
    requires_multiple_departments: bool
    primary_department_id: str
    supporting_department_ids: list[str] = Field(max_length=19)
    execution_type: Literal["single", "parallel", "sequential", "mixed"]
    confidence: float = Field(ge=0.8, le=1)
    requires_admin_review: bool
    review_reasons: list[str] = Field(max_length=0)
    tasks: list[Work] = Field(min_length=1, max_length=20)

    @model_validator(mode="after")
    def check_graph(self):
        primary = self.primary_department_id
        depts = [primary, *self.supporting_department_ids]
        multi = len(depts) > 1
        if (self.requires_admin_review or multi != self.requires_multiple_departments
                or multi != (self.classification_type == "multi_department")
                or len(set(depts)) != len(depts)
                or sorted(depts) != sorted(t.department_id for t in self.tasks)):
            raise ValueError("Inconsistent department membership")
        stages = {}
        self.tasks.sort(key=lambda t: t.sequence)
        for task in self.tasks:
            code = task.department_id
            if (code not in DEPARTMENTS or task.department_name != DEPARTMENTS[code][0]
                    or (task.role == "primary") != (code == primary)):
                raise ValueError("Unknown department or role")
            for value in (task.task_title, task.task_description):
                if guard.scan(value)[1] or re.search(r"@|(?:\d[ .-]?){7}|\bhttps?://", value):
                    raise ValueError("Unsafe instructions")
            deps = task.depends_on
            if (task.task_key in stages or len(set(deps)) != len(deps)
                    or any(d not in stages for d in deps)
                    or task.sequence != 1 + max((stages[d] for d in deps), default=0)):
                raise ValueError("Invalid dependencies")
            stages[task.task_key] = task.sequence
        depth = max(stages.values())
        expected = ("single" if not multi else "parallel" if depth == 1 else
                    "sequential" if depth == len(stages) else "mixed")
        if self.execution_type != expected:
            raise ValueError("Inconsistent execution order")
        return self


def _cipher():
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None,
               info=b"CivicResolve department plan v1").derive(get_settings().get_auth_secret().encode())
    return Fernet(base64.urlsafe_b64encode(key))


def _digest(text):
    return hashlib.sha256((text or "").strip().encode()).hexdigest()


class _ScoredWork(Work):
    confidence: float = Field(ge=0, le=1)


class _ReviewPlan(Plan):
    # Re-run all structural and security checks even when supporting scores are low.
    # This type cannot be used by the task dispatcher.
    tasks: list[_ScoredWork] = Field(min_length=2, max_length=20)
    confidence: float = Field(ge=0, le=1)


class PrimaryOnly(BaseModel):
    """Authenticated routing metadata only. Never authorize an unvalidated task."""
    primary_department_id: str
    category: str
    subcategory: str
    reason: Literal["support_confidence", "planning_incomplete"]


def independent_primary(raw, result, errors):
    g = result.grievance
    data = raw.get("department_coordination")
    code = g.responsible_department_id
    if (not isinstance(data, dict) or data.get("schema_version") != "1.0"
            or raw.get("classification_status") != "classified" or code not in DEPARTMENTS
            or g.responsible_department != DEPARTMENTS[code][0]
            or data.get("primary_department_id") != code or result.complaintFields.officialDepartmentId != code
            or not g.category or not g.complaint_subcategory):
        return None
    confidence = raw.get("classification_confidence", raw.get("confidence"))
    if confidence is not None and (type(confidence) not in (int, float) or not 0.8 <= confidence <= 1):
        return None

    if data.get("classification_type") == "uncertain":
        # Only the known planner fallback, never security, attribution or dependency conflicts.
        if (data.get("requires_admin_review") is not True or data.get("execution_type") != "undetermined"
                or data.get("requires_multiple_departments") is not False
                or data.get("tasks") != [] or data.get("supporting_department_ids") != []
                or set(data) != set(Plan.model_fields)
                or data.get("review_reasons") not in (["INSUFFICIENT_INFORMATION"], ["LOW_CONFIDENCE"])):
            return None
        # Without an explicit primary confidence only allow a corroborated
        # missed-collection report. Never infer primary confidence from the plan.
        if confidence is None:
            if (code != "D003" or g.category_id != "C006" or
                    not re.search(r"garbage|waste|कचरा|कचऱ|कूड़ा", result.complaintFields.description or "", re.I)):
                return None
        reason = "planning_incomplete"
    else:
        # A low supporting score can coexist with a verified independent primary.
        if any(e["type"] != "greater_than_equal" or e["loc"][-1:] != ("confidence",) for e in errors):
            return None
        try:
            checked = _ReviewPlan.model_validate(data)
        except ValidationError:
            return None
        lead = next(t for t in checked.tasks if t.role == "primary")
        if lead.depends_on or lead.confidence < 0.8 or not any(t.confidence < 0.8 for t in checked.tasks):
            return None
        reason = "support_confidence"
    return PrimaryOnly(primary_department_id=code, category=g.category,
                       subcategory=g.complaint_subcategory, reason=reason)


def issue(raw, result, original=None):
    if "department_coordination" not in raw:
        return None  # Older servers retain single-department routing.
    fields = result.complaintFields
    g = result.grievance
    if not g or result.securityNotice or not g.category_id:
        return "review"
    try:
        plan = Plan.model_validate(raw["department_coordination"])
    except ValidationError as exc:
        plan = independent_primary(raw, result, exc.errors(include_input=False))
        if not plan:
            return "review"
    if plan.primary_department_id != g.responsible_department_id or fields.officialDepartmentId != plan.primary_department_id:
        return "review"
    if isinstance(plan, Plan) and not plan.requires_multiple_departments:
        return None
    packet = dict(category=g.category_id, primary_only=isinstance(plan, PrimaryOnly), plan=plan.model_dump(),
                  descriptions=[_digest(x) for x in (fields.description, original, result.reviewDescription) if x])
    return _cipher().encrypt(json.dumps(packet, ensure_ascii=False).encode()).decode()


def read_plan(token, case):
    # None means legacy/single. False means review required; never silently
    # turn a malformed, stale or low-confidence plan into a partial assignment.
    if token is None:
        return None
    try:
        packet = json.loads(_cipher().decrypt(token.encode(), ttl=86400))
        plan = (PrimaryOnly if packet.get("primary_only") else Plan).model_validate(packet["plan"])
    except (InvalidToken, ValueError, KeyError, TypeError):
        return False
    if (packet["category"] != case.category_id or plan.primary_department_id != case.official_department_id
            or _digest(case.description) not in packet["descriptions"]):
        return False
    return plan
