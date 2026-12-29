"""Run interactively with python -m scripts.bootstrap_admin on the backend laptop."""
from getpass import getpass
from fastapi import HTTPException
from pydantic import ValidationError
from db.session import get_session_factory
from services.staff import NewStaff, provision, invite, log
from models.staff import Staff
from models.user import User
from datetime import datetime, timezone


def main():
    try:
        data = NewStaff(fullName=input("Administrator name: "), email=input("Official email: "),
                        mobileNumber=getpass("Verified mobile number: "))
        with get_session_factory()() as db:
            admin = db.query(User).filter_by(role="admin").first()
            if admin is None:
                result = provision(db, data)
            else:
                account = db.query(Staff).filter_by(user_id=admin.user_id).with_for_update().first()
                if (not account or not admin.is_active or admin.password_hash or not account.activation_hash
                        or admin.email != str(data.email) or admin.mobile_number != data.mobileNumber
                        or account.activation_until > datetime.now(timezone.utc)):
                    raise SystemExit("An administrator already exists. Only expired initial invitations can be renewed.")
                result = invite(db, account)
                log(db, admin, "reset", current=account.employee_id)
                db.commit()
    except ValidationError:
        raise SystemExit("Invalid administrator details.")
    except HTTPException as exc:
        raise SystemExit(exc.detail)
    print("Employee ID:", result["employee"])
    print("Open /staff and use this private activation code within 30 minutes:", result["token"])


if __name__ == "__main__":
    main()
