from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from api.dependencies import require_roles, require_roles_with_csrf
from db.session import get_db
from models.user import User
from schemas.complaint import OfficerComplaintOut, OfficerComplaintUpdateRequest
from services import complaint_service

router = APIRouter(prefix="/officer", tags=["Officer"])


@router.get("/complaints", response_model=list[OfficerComplaintOut])
def list_department_complaints(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("officer")),
) -> list[OfficerComplaintOut]:
    return complaint_service.get_officer_department_complaints(db, current_user)


@router.patch("/complaints/{complaint_id}", response_model=OfficerComplaintOut)
def update_department_complaint(
    complaint_id: str,
    payload: OfficerComplaintUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles_with_csrf("officer")),
) -> OfficerComplaintOut:
    return complaint_service.officer_update_complaint(
        db, complaint_id, current_user, payload
    )
