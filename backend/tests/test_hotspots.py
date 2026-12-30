"""Synthetic evidence and proposed wire contract. No network or database required."""
import json
from datetime import datetime, timedelta, timezone
from unittest import TestCase
from types import SimpleNamespace

from services.hotspots import analyze, area, comparison, normalize
from services.hotspot_client import payload, validate


def report(day, fixed=None):
    start = datetime(2026, 1, 1, tzinfo=timezone.utc)
    return dict(complaint_id=f"CR-2026-{day:08d}", submitted_at=(start + timedelta(days=day)).isoformat(),
                resolved_at=(start + timedelta(days=fixed)).isoformat() if fixed is not None else None,
                category_id="C003", department_id="D002", description="Water pipeline leak",
                source="genuine_complaint", resolution_verified=fixed is not None)


class HotspotTests(TestCase):
    def test_demo(self):
        duplicate, recurring = comparison()
        self.assertEqual((duplicate["classification"], duplicate["distinct_incident_count"]), ("duplicate_reports", 1))
        self.assertEqual((recurring["classification"], recurring["distinct_incident_count"]), ("recurring_problem", 3))

    def test_time_is_not_repair_evidence(self):
        self.assertEqual(analyze([report(1), report(100)])["classification"], "insufficient_evidence")
        self.assertEqual(analyze([report(1, 5), report(3)])["classification"], "duplicate_reports")
        self.assertEqual(analyze([report(1, 2), report(3)])["classification"], "recurring_problem")
        self.assertEqual(analyze([report(1)])["classification"], "single_incident")
        self.assertEqual(analyze([])["classification"], "insufficient_evidence")

    def test_possible_hotspot(self):
        rows = [report(1, 2), report(50, 52), report(90)]
        related = [dict(report(80), category_id="C001", department_id="D001")]
        self.assertEqual(analyze(rows, related)["classification"], "possible_hotspot")
        self.assertEqual(analyze(rows, related, True)["classification"], "insufficient_evidence")

    def test_location(self):
        self.assertEqual(normalize("  शिवाजी नगर,   नांदेड."), normalize("शिवाजी नगर नांदेड"))
        self.assertNotEqual(normalize("Road 2"), normalize("Road 20"))

    def test_area_context_is_separate(self):
        def place(address):
            return area(SimpleNamespace(location_address=address, location_city="", location_area=""))
        self.assertEqual(place("School, Market Area, Nanded"), place("Park, Market Area, Nanded"))
        self.assertNotEqual(place("School, Market Area, Nanded"), place("School, Market Area, Pune"))
        self.assertIsNone(place("School near the market"))
        rows = [report(1), report(2)]
        context = [dict(report(0), nearby=True)]
        self.assertEqual(analyze(rows, context)["distinct_incident_count"], 1)
        self.assertEqual(len(payload(rows, context, "en")[0]["candidate_cases"]), 1)

    def test_duplicate_confirmation_without_generation(self):
        rows = [report(1), report(2)]
        req, aliases = payload(rows, [], "en")
        first, last = req["candidate_cases"][0], req["current_complaint"]
        group = dict(incident_id="INC-001", complaint_ids=list(aliases),
                     first_reported_at=first["submitted_at"], last_reported_at=last["submitted_at"], resolved_at=None)
        result = dict(classification="duplicate_reports", recurrence_detected=False, hotspot_detected=False,
                      demo_only=False, report_count=2, distinct_incident_count=1, duplicate_report_count=1,
                      confidence="medium", location=dict(locality="Site A", city="Withheld", location_group_id="LOC-001"),
                      incident_groups=[group], supporting_cases=[dict(first, similarity_score=0.98,
                      relationship="duplicate_report")], pattern_summary="Two reports.",
                      possible_root_causes=[], uncertainty="May refer to one leak.",
                      preventive_recommendations=[], suggested_department_ids=["D002"],
                      officer_review_required=True, automatic_action_allowed=False, explanation_status="unavailable")
        response = dict(ok=True, schema_version="1.0", request_id=req["request_id"], analysis=result)
        self.assertEqual(validate(response, req, analyze(rows), aliases)["status"], "unavailable")
        result["preventive_recommendations"] = ["Replace the pipe."]
        with self.assertRaises(ValueError):
            validate(response, req, analyze(rows), aliases)

    def test_explanation_contract(self):
        rows = [report(1, 4), report(90)]
        local = analyze(rows)
        req, aliases = payload(rows, [], "mr")
        self.assertRegex(req["request_id"], r"^HOTSPOT-[A-Z]{16}$")
        self.assertEqual(req["current_complaint"]["source"], "genuine_complaint")
        self.assertEqual(len(aliases), len(rows))
        for row in rows:
            self.assertNotIn(row["complaint_id"], json.dumps(req))
        wire = req["candidate_cases"] + [req["current_complaint"]]
        self.assertEqual(req["language"], "mr")
        self.assertNotIn("location_address", json.dumps(req))
        groups = [dict(incident_id=str(i), complaint_ids=[r["complaint_id"]],
                       first_reported_at=r["submitted_at"], last_reported_at=r["submitted_at"],
                       resolved_at=r.get("resolved_at")) for i, r in enumerate(wire)]
        ref = dict(req["candidate_cases"][0], similarity_score=0.91, relationship="previous_incident")
        cause = dict(cause="A worn joint is possible.", supporting_complaint_ids=[wire[0]["complaint_id"]])
        result = dict(classification="recurring_problem", recurrence_detected=True, hotspot_detected=False,
                      demo_only=False, report_count=2, distinct_incident_count=2, duplicate_report_count=0,
                      confidence="medium", location=dict(locality="Site A", city="Withheld", location_group_id="LOC-001"),
                      incident_groups=groups, supporting_cases=[ref], pattern_summary="A second leak was reported.",
                      possible_root_causes=[cause], uncertainty="An inspection is required.",
                      preventive_recommendations=["Check the affected joints."], suggested_department_ids=["D002"],
                      officer_review_required=True, automatic_action_allowed=False, explanation_status="generated")
        response = dict(ok=True, schema_version="1.0", request_id=req["request_id"], analysis=result)
        validated = validate(response, req, local, aliases)
        self.assertEqual(validated["status"], "generated")
        self.assertEqual(validated["causes"][0]["supporting_complaint_ids"], [rows[0]["complaint_id"]])
        with self.assertRaises(ValueError):
            validate(dict(response, analysis=dict(result, explanation_status="unavailable")), req, local, aliases)
        for change in (dict(automatic_action_allowed=True), dict(demo_only=True), dict(report_count=5),
                       dict(supporting_cases=[dict(ref, department_id="D001")]),
                       dict(possible_root_causes=[dict(cause, supporting_complaint_ids=["UNKNOWN"])])):
            with self.assertRaises(ValueError):
                validate(dict(response, analysis=dict(result, **change)), req, local, aliases)
