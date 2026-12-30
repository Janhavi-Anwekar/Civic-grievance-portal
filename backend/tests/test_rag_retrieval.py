"""Synthetic, offline checks for the staff recommendation boundary."""
import asyncio
import json
import unittest
from types import SimpleNamespace as NS
from unittest.mock import Mock, patch
from uuid import uuid4

import httpx
from fastapi import BackgroundTasks, HTTPException
from config.settings import Settings
from services import rag_retrieval as rag


class RetrievalTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.cfg = Settings(_env_file=None, ai_base_url="http://ai.test",
                            GRIEVANCE_AI_RAG_RETRIEVAL_KEY="synthetic-read",
                            GRIEVANCE_AI_RAG_SYNC_KEY="synthetic-write", ai_api_key="synthetic-api")
        self.cat = NS(category_id="C006", category="Sanitation and Waste", subcategory="Missed waste collection",
                      responsible_department_id="D003", responsible_department="Sanitation Department",
                      sensitive=False, identity_hiding=False, auto_resolution_allowed=True)
        self.case = NS(category_id="C006", category=self.cat.category, subcategory=self.cat.subcategory,
                       department_id="sanitation", official_department_id="D003", assigned_officer_id=1, escalation_level=0,
                       description="PRIVATE", status="assigned", transfer_requested=False)
        dept = NS(department_id="D003", department_name="Sanitation Department")
        self.db = Mock()
        self.db.get.side_effect = lambda model, _: {
            rag.Category: self.cat, rag.Department: dept, rag.Complaint: self.case}[model]
        self.query = rag.query_for(self.db, self.case)
        rag._cache.clear()
        self.addCleanup(rag._cache.clear)

    async def test_contract(self):
        doc = uuid4()
        def respond(request):
            self.assertEqual(request.headers["X-RAG-Retrieval-Key"], "synthetic-read")
            self.assertEqual(request.url.path, "/api/rag/retrieve")
            data = json.loads(request.content)
            rid = data.pop("request_id")
            self.assertEqual(data, dict(category_id="C006", responsible_department_id="D003",
                sanitized_problem="Missed waste collection", language="en",
                auto_resolution_allowed=True, identity_hiding=False, is_sensitive=False))
            item = dict(document_id=str(doc), document_version=1, category_id="C006",
                responsible_department_id="D003", similarity_score=0.85,
                sanitized_problem="UNTRUSTED", sanitized_resolution="UNTRUSTED",
                verified_at="2026-01-02T00:00:00Z", resolved_at="2026-01-01T00:00:00Z")
            return httpx.Response(200,json=dict(request_id=rid,status="ok",results=[item,item]))
        refs = await rag.retrieve(self.query, self.cfg, httpx.MockTransport(respond))
        self.assertEqual(refs, (rag.Ref(doc,1,0.85),))
        fields = dict(category_id="C006", responsible_department_id="D003", category=self.cat.category,
                      subcategory=self.cat.subcategory, sanitized_problem="Approved issue",
                      sanitized_resolution="Approved action", verified_at="2026-01-02",resolved_at="2026-01-01")
        row = NS(document_id=doc, version=1, complaint_id="old", fields=fields)
        rows = self.db.execute.return_value.mappings
        rows.return_value = [row]
        with patch.object(rag, "snapshot", return_value=fields):
            self.assertEqual(rag.approved_matches(self.db,"new",self.query,refs)[0]["resolution"],"Approved action")
            row.version = 2
            self.assertFalse(rag.approved_matches(self.db,"new",self.query,refs))
            rows.return_value = []
            self.assertFalse(rag.approved_matches(self.db,"new",self.query,refs))

    def test_policy_and_ownership(self):
        for obj, attr, value in [(self.cat,"sensitive",True),(self.cat,"identity_hiding",True),
                (self.cat,"auto_resolution_allowed",False),(self.case,"transfer_requested",True),
                (self.case,"status","closed"),(self.case,"department_id","other")]:
            with patch.object(obj, attr, value):
                self.assertIsNone(rag.query_for(self.db,self.case))
        officer = NS(officer_id=2,department_id="D003",escalation_level=0)
        self.db.query.return_value.filter_by.return_value.first.return_value = officer
        actor = NS(role="officer",user_id=2,department_id="sanitation")
        for role in ("citizen","officer"):
            with patch.object(actor,"role",role), self.assertRaises(HTTPException) as exc:
                rag.recommendations(self.db,actor,"new",BackgroundTasks())
            self.assertEqual(exc.exception.status_code,403)
        officer.officer_id = 1
        with patch.object(officer, "escalation_level", 1), self.assertRaises(HTTPException) as exc:
            rag.recommendations(self.db, actor, "new", BackgroundTasks())
        self.assertEqual(exc.exception.status_code, 403)
        with patch.object(rag,"get_settings",return_value=self.cfg):
            self.assertEqual(rag.recommendations(self.db,actor,"new",BackgroundTasks())["status"],"loading")
        self.cfg.rag_retrieval_key = self.cfg.rag_sync_key
        self.assertIsNone(rag.credentials(self.cfg))

    async def test_cache_and_failure(self):
        with patch.object(rag,"get_settings",return_value=self.cfg), patch.object(
                rag,"current_query",return_value=self.query), patch.object(rag,"retrieve",return_value=()) as fetch:
            await asyncio.gather(rag.warm("test"),rag.warm("test"))
            fetch.assert_awaited_once()
            self.assertEqual(rag._cache[self.query][1:], ("ready",()))
            rag._cache.clear()
            fetch.side_effect = httpx.ReadTimeout("synthetic")
            await rag.warm("test")
            self.assertEqual(rag._cache[self.query][1], "unavailable")

