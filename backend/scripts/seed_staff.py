"""
Seed verified Officer and Administrator accounts in PostgreSQL for local RBAC testing.
Public registration always assigns the 'citizen' role; elevated roles are only provisioned
server-side via database/CLI administration.
"""
from datetime import datetime, timezone
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from db.session import get_session_factory
from models.user import User
from repositories import auth_repository

STAFF_ACCOUNTS = [
    {
        "full_name": "Water Supply Dept. Officer",
        "mobile_number": "9800000002",
        "email": "water.officer@jansetu.local",
        "address": "Municipal Water Works Office",
        "preferred_language": "en",
        "role": "officer",
        "department_id": "water-supply",
    },
    {
        "full_name": "Portal Administrator",
        "mobile_number": "9800000003",
        "email": "admin@jansetu.local",
        "address": "District Grievance Control Room",
        "preferred_language": "en",
        "role": "admin",
        "department_id": None,
    },
]


def seed_staff() -> None:
    session_factory = get_session_factory()
    db = session_factory()
    now = datetime.now(timezone.utc)
    try:
        for item in STAFF_ACCOUNTS:
            existing = auth_repository.get_registered_user_by_mobile(
                db, item["mobile_number"]
            )
            if existing is None:
                user = User(
                    full_name=item["full_name"],
                    mobile_number=item["mobile_number"],
                    email=item["email"],
                    address=item["address"],
                    preferred_language=item["preferred_language"],
                    role=item["role"],
                    department_id=item["department_id"],
                    is_registered_account=True,
                    is_mobile_verified=True,
                    is_active=True,
                    verified_at=now,
                )
                db.add(user)
                print(f"Created {item['role']} account ({item['mobile_number']})")
            else:
                existing.role = item["role"]
                existing.department_id = item["department_id"]
                existing.is_mobile_verified = True
                existing.is_active = True
                existing.verified_at = existing.verified_at or now
                print(f"Verified existing {item['role']} account ({item['mobile_number']})")
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit("Use python -m scripts.bootstrap_admin and the admin officer directory.")
