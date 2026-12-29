"""Staff provisioning and authenticator verification. Never store raw invitation tokens."""
import base64
from datetime import datetime, timedelta, timezone
import secrets
import time
import uuid

import pyotp
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from config.settings import get_settings
from models.auth import AuthSession
from models.staff import Activity, Officer, Staff
from models.user import User
from repositories import auth_repository
from services import auth_service
from services.department_ids import DEPARTMENTS as AI_DEPARTMENTS

# Directory-only routing. This does not enable D009 in the AI classifier.
DEPARTMENTS = {**AI_DEPARTMENTS, "D009": ("Women and Child Development Department", "women-child-development")}
from services.security import hash_password, hash_session_token, verify_password


class NewStaff(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    fullName: str = Field(min_length=2, max_length=120)
    email: EmailStr = Field(max_length=255)
    mobileNumber: str = Field(pattern=r"^[6-9][0-9]{9}$")
    designation: str = Field(max_length=120, default="")
    jurisdiction: str = Field(max_length=160, default="")
    department: str | None = None


def cipher():
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None,
               info=b"JanSetu staff TOTP v1").derive(get_settings().get_auth_secret().encode())
    return Fernet(base64.urlsafe_b64encode(key))


def log(db, actor, action, complaint=None, previous=None, current=None):
    account = db.get(Staff, actor.user_id)
    if not account:
        raise HTTPException(403, "Staff enrollment required.")
    db.add(Activity(employee_id=account.employee_id, action=action,
                    complaint_id=complaint, previous=previous, current=current))


def invite(db, account):
    token = secrets.token_urlsafe(32)
    account.activation_hash = hash_session_token(token)
    account.activation_until = datetime.now(timezone.utc) + timedelta(minutes=30)
    account.mfa_secret = None
    account.last_counter = None
    db.query(AuthSession).filter_by(user_id=account.user_id, revoked_at=None).update(
        {"revoked_at": datetime.now(timezone.utc)})
    return {"employee": account.employee_id, "token": token}


def provision(db, data, admin=None):
    bootstrap = admin is None
    if bootstrap:
        db.execute(text("LOCK TABLE staff_accounts IN SHARE ROW EXCLUSIVE MODE"))
        if db.query(User).filter_by(role="admin").first():
            raise HTTPException(409, "An administrator already exists.")
    elif data.department not in DEPARTMENTS:
        raise HTTPException(422, "Invalid department.")
    number = db.scalar(text("SELECT nextval('staff_number')"))
    employee = ("ADM" if bootstrap else "OFF") + f"-{number:06d}"
    user = User(full_name=data.fullName, mobile_number=data.mobileNumber,
                email=str(data.email), is_active=True, is_registered_account=True,
                is_mobile_verified=False, role="admin" if bootstrap else "officer",
                department_id=None if bootstrap else DEPARTMENTS[data.department][1])
    try:
        db.add(user)
        db.flush()
        account = Staff(user_id=user.user_id, employee_id=employee)
        db.add(account)
        db.flush()
        if not bootstrap:
            db.add(Officer(officer_id=uuid.uuid4(), user_id=user.user_id,
                           department_id=data.department, designation=data.designation,
                           jurisdiction=data.jurisdiction, created_by=admin.user_id))
        result = invite(db, account)
        log(db, admin or user, "created", current=employee)
        db.commit()
        return result
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Account details already registered.")


def enrollment(db, token):
    account = db.query(Staff).filter_by(activation_hash=hash_session_token(token)).with_for_update().first()
    if not account or account.activation_until <= datetime.now(timezone.utc) or not db.get(User, account.user_id).is_active:
        raise HTTPException(401, "Invalid or expired invitation.")
    return account


def start_enrollment(db, token):
    account = enrollment(db, token)
    if not account.mfa_secret:
        account.mfa_secret = cipher().encrypt(pyotp.random_base32().encode()).decode()
    secret = cipher().decrypt(account.mfa_secret.encode()).decode()
    db.commit()
    return {"secret": secret}


def authenticate(db, employee, password, code, token=None):
    settings = get_settings()
    now = datetime.now(timezone.utc)
    if token:
        account = enrollment(db, token)
    else:
        account = db.query(Staff).filter_by(employee_id=employee).with_for_update().first()
    error = HTTPException(401, "Invalid staff credentials.")
    if not account or not account.mfa_secret or (not token and account.activation_hash):
        raise error
    user = db.get(User, account.user_id)
    if not user.is_active or user.role not in ("admin", "officer"):
        raise error
    key = "staff:" + account.employee_id
    auth_service._check_brute_force_lock(db, key, now)
    secret = cipher().decrypt(account.mfa_secret.encode()).decode()
    counter = int(time.time()) // 30
    if ((not token and not verify_password(password, user.password_hash or ""))
            or counter <= (account.last_counter or 0)
            or not pyotp.TOTP(secret).verify(code, for_time=now)):
        auth_service._record_failed_attempt(db, key, now, settings.login_max_failures,
                                            settings.login_lockout_seconds)
        log(db, user, "failedLogin")
        db.commit()
        raise error
    if token:
        if len(password.strip()) < 12:
            raise HTTPException(422, "Password must contain at least 12 characters.")
        user.password_hash = hash_password(password)
        account.activation_hash = account.activation_until = None
        log(db, user, "activated")
    account.last_counter = counter
    auth_repository.reset_rate_limit(db, key)
    log(db, user, "login")
    return auth_service._create_user_session(db, settings, user)
