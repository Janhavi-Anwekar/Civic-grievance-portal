"""Offline-safe policy checks; no database or real clock changes."""
import unittest
from datetime import datetime, timedelta, timezone

from services.followups import Followup, demo, remind


class ReminderPolicy(unittest.TestCase):
    def test_demo_boundaries(self):
        for urgent, hours in ((False, 24), (True, 4)):
            self.assertIsNone(demo(hours-1, urgent)["followup"]["reminded"])
            due = demo(hours, urgent)
            self.assertEqual(due["followup"]["reminded"], due["now"])
            self.assertEqual(due["followup"]["attention"], urgent)
            self.assertEqual(demo(720, urgent)["status"], "awaiting_citizen")

    def test_at_most_once(self):
        now = datetime.now(timezone.utc)
        row = Followup(due_at=now, urgent=True)
        remind(row, now)
        remind(row, now + timedelta(days=2))
        self.assertEqual((row.reminded_at, row.flagged_at), (now, now))

    def test_reply_or_cancellation_stops_reminder(self):
        now = datetime.now(timezone.utc)
        for row in (Followup(answer="persists"), Followup(ended_at=now)):
            row.due_at = now
            row.urgent = True
            remind(row, now)
            self.assertIsNone(row.reminded_at)
            self.assertIsNone(row.flagged_at)
