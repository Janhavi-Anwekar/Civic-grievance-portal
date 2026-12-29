from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session
from api.dependencies import (
    get_current_session_and_user,
    require_csrf,
)
from config.settings import Settings, get_settings
from db.session import get_db
from models.auth import AuthSession
from models.user import User
from schemas.auth import (
    AuthSessionResponse,
    LoginRequestOtpRequest,
    OtpDispatchResponse,
    ProfileUpdateRequest,
    RegisterStartRequest,
    ResendOtpRequest,
    UserProfileOut,
    VerifyOtpRequest,
)
from services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _set_session_cookie(
    response: Response, raw_token: str, settings: Settings
) -> None:
    response.set_cookie(
        key=settings.session_cookie_name,
        value=raw_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        max_age=settings.session_ttl_minutes * 60,
        path="/",
    )


@router.post(
    "/register",
    response_model=OtpDispatchResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_citizen(
    payload: RegisterStartRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> OtpDispatchResponse:
    return auth_service.start_citizen_registration(db, settings, payload)


@router.post(
    "/register/verify-otp",
    response_model=AuthSessionResponse,
)
def verify_register_otp(
    payload: VerifyOtpRequest,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthSessionResponse:
    raw_token, _, session_resp = auth_service.verify_registration_otp(
        db, settings, payload
    )
    _set_session_cookie(response, raw_token, settings)
    return session_resp


@router.post(
    "/otp/resend",
    response_model=OtpDispatchResponse,
)
def resend_verification_otp(
    payload: ResendOtpRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> OtpDispatchResponse:
    return auth_service.resend_otp(db, settings, payload)


@router.post(
    "/login/request-otp",
    response_model=OtpDispatchResponse,
)
def request_login_otp(
    payload: LoginRequestOtpRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> OtpDispatchResponse:
    return auth_service.request_login_otp(db, settings, payload)


@router.post(
    "/login/verify-otp",
    response_model=AuthSessionResponse,
)
def verify_login_otp(
    payload: VerifyOtpRequest,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthSessionResponse:
    raw_token, _, session_resp = auth_service.verify_login_otp(
        db, settings, payload
    )
    _set_session_cookie(response, raw_token, settings)
    return session_resp


@router.post("/logout")
def logout(
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    session_and_user: tuple[AuthSession, User] = Depends(
        get_current_session_and_user
    ),
    _: User = Depends(require_csrf),
) -> dict[str, bool]:
    session, _user = session_and_user
    from datetime import datetime, timezone

    if _user.role != "citizen":
        from services.staff import log
        log(db, _user, "logout")
    session.revoked_at = datetime.now(timezone.utc)
    db.commit()
    response.delete_cookie(key=settings.session_cookie_name, path="/")
    return {"success": True}


@router.get("/me", response_model=AuthSessionResponse)
def get_me(
    session_and_user: tuple[AuthSession, User] = Depends(
        get_current_session_and_user
    ),
) -> AuthSessionResponse:
    session, user = session_and_user
    return AuthSessionResponse(
        success=True,
        user=auth_service.to_user_profile_out(user),
        csrfToken=session.csrf_token,
    )


@router.patch("/me", response_model=UserProfileOut)
def update_me(
    payload: ProfileUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_csrf),
) -> UserProfileOut:
    return auth_service.update_own_profile(db, current_user, payload)
