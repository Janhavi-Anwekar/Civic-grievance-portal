"""From backend, run python -m scripts.recover_admin in a private elevated Windows console.

Trust boundary: local Windows administrators with access to this trusted backend
installation. Keep the console free of recording, transcription and screen sharing.
"""
import ctypes
import sys
from datetime import datetime, timezone
from getpass import getpass

from db.session import get_session_factory
from models.staff import Staff
from models.user import User
from services import staff


class Refused(Exception):
    pass


def _operator():
    if sys.platform != "win32" or not all(s.isatty() for s in (sys.stdin, sys.stdout, sys.stderr)):
        raise Refused("Use an interactive Windows terminal without redirection.")
    if ctypes.windll.shell32.IsUserAnAdmin() != 1:
        raise Refused("Open a private terminal as a Windows administrator.")
    name = ctypes.create_unicode_buffer(257)
    length = ctypes.c_ulong(len(name))
    if not ctypes.windll.advapi32.GetUserNameW(name, ctypes.byref(length)) or not name.value:
        raise Refused("Cannot identify the Windows operator.")
    return name.value


def _check(db, employee, email, mobile, *, lock=False):
    query = db.query(Staff, User).join(User, User.user_id == Staff.user_id).filter(
        Staff.employee_id == employee, User.role == "admin", User.is_active.is_(True)
    )
    row = (query.with_for_update() if lock else query).one_or_none()
    if not row or not row.User.password_hash or row.User.email != email or row.User.mobile_number != mobile:
        raise Refused("No enabled, previously activated administrator matches those details.")
    account, user = row
    if account.activation_hash and (not account.activation_until or
                                    account.activation_until > datetime.now(timezone.utc)):
        raise Refused("A recovery invitation is pending. Wait for expiry before retrying.")
    return account, user


def recover():
    operator = _operator()
    factory = get_session_factory()
    details = (input("Administrator employee ID: ").strip().upper(),
               getpass("Registered email: ").strip(), getpass("Registered mobile: ").strip())
    with factory() as db:
        account, user = _check(db, *details)
        snapshot = (user.user_id, user.password_hash, account.activation_hash)

    phrase = f"RECOVER {details[0]}"
    print("This revokes every session and replaces MFA. Sign-in requires reactivation.")
    if input(f"Type {phrase} to confirm: ") != phrase:
        raise Refused("Cancelled. No changes made.")

    # Never hold row locks while waiting for input. Recheck after confirmation.
    with factory.begin() as db:
        account, user = _check(db, *details, lock=True)
        if snapshot != (user.user_id, user.password_hash, account.activation_hash):
            raise Refused("Account changed during confirmation. Start again.")
        invitation = staff.invite(db, account)
        staff.log(db, user, "adminRecovery", current=operator[:160])
    return invitation


def main():
    try:
        result = recover()
    except Refused as exc:
        print(str(exc), file=sys.stderr)
        return 1
    except (EOFError, KeyboardInterrupt, Exception):
        # Database exceptions can include bound parameters. Never echo them.
        print("Recovery interrupted or failed. Check account status before retrying.", file=sys.stderr)
        return 1
    print("Use this private invitation at /staff within 30 minutes. Close this terminal afterwards.")
    print(result["token"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
