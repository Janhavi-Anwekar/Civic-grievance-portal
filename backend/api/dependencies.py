from collections.abc import Callable
from datetime import datetime, timezone
import hmac
from typing import Optional
from fastapi import Cookie, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session
from config.settings import Settings, get_settings
from db.session import get_db
from models.auth import AuthSession
from models.user import User
from models.staff import Staff
from repositories import auth_repository
from services.security import hash_session_token


def _resolve_session_and_user(
    db: Session,
    raw_token: Optional[str],
) -> Optional[tuple[AuthSession, User]]:
    if not raw_token:
        return None

    token_hash = hash_session_token(raw_token)
    session = auth_repository.get_session_by_token_hash(db, token_hash)
    if session is None or session.revoked_at is not None:
        return None

    now = datetime.now(timezone.utc)
    if session.expires_at <= now:
        return None

    user = auth_repository.get_user_by_id(db, session.user_id)
    if user is None or not user.is_active or (user.role == "citizen" and not user.is_mobile_verified):
        return None

    if user.role != "citizen":
        account = db.get(Staff, user.user_id)
        if not account or account.activation_hash or not account.mfa_secret:
            return None
    session.last_seen_at = now
    db.commit()
    return session, user


def get_optional_session_and_user(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    session_cookie: Optional[str] = Cookie(default=None, alias="jansetu_session"),
) -> Optional[tuple[AuthSession, User]]:
    _ = settings
    return _resolve_session_and_user(db, session_cookie)


def get_current_session_and_user(
    resolved: Optional[tuple[AuthSession, User]] = Depends(
        get_optional_session_and_user
    ),
) -> tuple[AuthSession, User]:
    if resolved is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required or session expired.",
        )
    return resolved


def get_current_user(
    session_and_user: tuple[AuthSession, User] = Depends(
        get_current_session_and_user
    ),
) -> User:
    return session_and_user[1]


def require_csrf(
    session_and_user: tuple[AuthSession, User] = Depends(
        get_current_session_and_user
    ),
    x_csrf_token: Optional[str] = Header(default=None, alias="X-CSRF-Token"),
) -> User:
    session, user = session_and_user
    if not x_csrf_token or not hmac.compare_digest(x_csrf_token, session.csrf_token):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Missing or invalid CSRF token.",
        )
    return user


def require_roles(*allowed_roles: str) -> Callable[[User], User]:
    def dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient role permissions for this operation.",
            )
        return current_user

    return dependency


def require_roles_with_csrf(*allowed_roles: str) -> Callable[[User], User]:
    def dependency(current_user: User = Depends(require_csrf)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient role permissions for this operation.",
            )
        return current_user

    return dependency
