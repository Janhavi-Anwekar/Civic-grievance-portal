import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from api.dependencies import require_roles, require_roles_with_csrf
from db.session import get_db
from models.user import User
from repositories import auth_repository, complaint_repository
from schemas.auth import AdminUserRoleUpdateRequest, UserProfileOut
from schemas.complaint import OfficerComplaintOut
from services import auth_service, complaint_service

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get("/users", response_model=list[UserProfileOut])
def list_users(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
) -> list[UserProfileOut]:
    users = auth_repository.list_registered_users(db)
    return [auth_service.to_user_profile_out(u) for u in users]


@router.patch("/users/{user_id}/role", response_model=UserProfileOut)
def update_user_role(
    user_id: str,
    payload: AdminUserRoleUpdateRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles_with_csrf("admin")),
) -> UserProfileOut:
    try:
        parsed_id = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Invalid user_id UUID.",
        )
    target = db.get(User, parsed_id)
    if payload.role != "citizen" or (target and target.role != "citizen"):
        raise HTTPException(403, "Use the dedicated staff provisioning workflow.")
    return auth_service.admin_update_user_role(db, parsed_id, payload)


@router.get("/complaints", response_model=list[OfficerComplaintOut])
def list_all_complaints_admin(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
) -> list[OfficerComplaintOut]:
    rows = complaint_repository.list_all_complaints(db)
    return [complaint_service.to_officer_complaint_out(c) for c in rows]
