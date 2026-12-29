"""Run from backend with python -m unittest discover -s tests -p test_admin_recovery.py.

Integration test requires CIVIC_API_DATABASE_URL pointing to a fresh migrated
loopback database named staff_recovery_test_* on a nonstandard port.
"""
import os
import secrets
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pyotp
from fastapi import HTTPException
from sqlalchemy.engine import make_url

from db.session import get_engine, get_session_factory
from models.auth import AuthSession
from models.staff import Activity, Staff
from models.user import User
from scripts import recover_admin as cli
from services import staff
from services.security import verify_password


class RecoveryTests(unittest.TestCase):
    def test_denied_before_database_access(self):
        with patch.object(cli, "get_session_factory") as factory, patch.object(
            cli.sys.stdin, "isatty", return_value=False
        ):
            with self.assertRaises(cli.Refused):
                cli.recover()
            factory.assert_not_called()

    def test_non_elevated(self):
        with patch.object(cli, "sys") as system, patch.object(cli, "ctypes") as win:
            system.platform = "win32"
            win.windll.shell32.IsUserAnAdmin.return_value = 0
            with self.assertRaisesRegex(cli.Refused, "Windows administrator"):
                cli.recover()

    def test_recovery(self):
        url = make_url(os.environ.get("CIVIC_API_DATABASE_URL") or "sqlite://")
        if not (url.get_backend_name() == "postgresql" and url.host == "127.0.0.1"
                and url.port and url.port != 5432 and not url.query
                and (url.database or "").startswith("staff_recovery_test_")):
            self.skipTest("Requires isolated PostgreSQL")
        self.assertTrue(get_engine().url == url)
        factory = get_session_factory()
        data = staff.NewStaff(fullName="Test Administrator", email="admin@example.org",
                              mobileNumber="9700000910")
        password = secrets.token_urlsafe(24)
        with factory() as db:
            self.assertEqual(db.query(User).count(), 0)
            initial = staff.provision(db, data)
            employee = initial["employee"]

        def attempt(emp=employee, email=str(data.email), mobile=data.mobileNumber, confirm=True):
            with patch.object(cli, "_operator", return_value="test-operator"), patch.object(
                cli, "getpass", side_effect=[email, mobile]
            ), patch("builtins.input", side_effect=[emp, f"RECOVER {emp}" if confirm else "no"]), patch(
                "builtins.print"
            ):
                return cli.recover()

        def activate(token, pwd):
            with factory() as db:
                secret = staff.start_enrollment(db, token)["secret"]
                now = datetime.now(timezone.utc)
                with patch.object(staff, "datetime") as clock:
                    clock.now.return_value = now
                    staff.authenticate(db, "", pwd, pyotp.TOTP(secret).at(now), token)
                return secret

        with self.assertRaises(cli.Refused):
            attempt()
        original = activate(initial["token"], password)
        with factory.begin() as db:
            user = db.query(User).one()
            uid = user.user_id
            user.is_active = False
        with self.assertRaises(cli.Refused):
            attempt()
        with factory.begin() as db:
            db.get(User, uid).is_active = True
        for args in ({"email": "wrong@example.org"}, {"mobile": "9700000911"},
                     {"emp": "UNKNOWN"}, {"confirm": False}):
            with self.assertRaises(cli.Refused):
                attempt(**args)
        with patch.object(staff, "log", side_effect=RuntimeError), self.assertRaises(RuntimeError):
            attempt()
        with factory() as db:
            self.assertIsNone(db.query(AuthSession).one().revoked_at)
            self.assertIsNotNone(db.get(Staff, uid).mfa_secret)
            officer = staff.provision(db, staff.NewStaff(fullName="Test Officer",
                mobileNumber="9700000911", email="officer@example.org", department="D002"),
                db.get(User, uid))
        activate(officer["token"], password)
        with self.assertRaises(cli.Refused):
            attempt(officer["employee"], "officer@example.org", "9700000911")
        invitation = attempt()
        with self.assertRaises(cli.Refused):
            attempt()
        with factory.begin() as db:
            account = db.get(Staff, uid)
            self.assertIsNone(account.mfa_secret)
            self.assertIsNone(account.last_counter)
            self.assertIsNotNone(db.query(AuthSession).filter_by(user_id=uid).one().revoked_at)
            self.assertIsNone(db.query(AuthSession).filter(AuthSession.user_id != uid).one().revoked_at)
            self.assertTrue(timedelta(minutes=29) < account.activation_until -
                            datetime.now(timezone.utc) <= timedelta(minutes=30))
            audit = db.query(Activity).filter_by(action="adminRecovery").one()
            self.assertEqual(audit.current, "test-operator")
            self.assertEqual(audit.employee_id, employee)
            account.activation_until = datetime.now(timezone.utc) - timedelta(seconds=1)
        with factory() as db, self.assertRaises(HTTPException):
            staff.enrollment(db, invitation["token"])
        renewed = attempt()
        with factory() as db, self.assertRaises(HTTPException):
            staff.enrollment(db, invitation["token"])
        new_password = secrets.token_urlsafe(24)
        replacement = activate(renewed["token"], new_password)
        self.assertTrue(replacement != original)
        with factory() as db:
            self.assertEqual(db.query(User).filter_by(role="admin").count(), 1)
            self.assertEqual(db.get(Staff, uid).employee_id, employee)
            self.assertIsNone(db.get(Staff, uid).activation_hash)
            self.assertTrue(verify_password(new_password, db.get(User, uid).password_hash))
            self.assertFalse(verify_password(password, db.get(User, uid).password_hash))
            with self.assertRaises(HTTPException):
                staff.enrollment(db, renewed["token"])

