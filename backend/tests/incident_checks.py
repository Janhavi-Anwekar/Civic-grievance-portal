"""Synthetic multi-citizen checks. Only run against a fresh migrated *_incident_test."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from uuid import uuid4
from unittest.mock import patch
import httpx

from db.session import get_engine, get_session_factory
from models.complaint import Complaint
from models.incident import Member, Decision
from models.user import User
from schemas.complaint import ComplaintSubmissionRequest
from services import incidents, incident_match
from services.complaint_service import persist_complaint_submission
from services.staff import NewStaff, provision
from tests.case_task_checks import login, info, check


def run():
    url = get_engine().url
    assert url.host == "127.0.0.1" and url.database.endswith("_incident_test")
    sessions = get_session_factory()
    with sessions() as db:
        assert not db.query(User).first()
        admin = login(provision(db, NewStaff(**info(0))))
    def officer(i, code):
        return login(check(admin.post("/api/staff/officers", json=dict(**info(i), department=code))))
    power, water = officer(1, "D005"), officer(2, "D002")
    start = (datetime.now(timezone.utc) - timedelta(days=1)).replace(hour=14, minute=30, second=0, microsecond=0)
    def submit(i, description, latitude=19.15, address="Sahil Nagar", date=start, asset=None, pipe=False, longitude=77.31):
        point = dict(lat=latitude, lon=longitude) if latitude else None
        data = ComplaintSubmissionRequest(description=description, inputLanguage="en",
            durationOfProblem="Since evening", location=dict(address=address, point=point),
            occurredAt=date, preferredDepartmentId="water-supply" if pipe else "electricity",
            infrastructureId=asset, idempotencyKey=uuid4().hex,
            categoryId="C003" if pipe else None, category="Water Supply" if pipe else None,
            subcategory="Pipeline leakage" if pipe else None)
        with sessions() as db:
            citizen = User(full_name="Synthetic Citizen", mobile_number=f"970010{i:04d}",
                           is_registered_account=True, is_mobile_verified=True)
            db.add(citizen)
            db.commit()
            cid = persist_complaint_submission(db=db, payload=data, authenticated_user=citizen).complaintId
        incidents.process(cid)
        return cid
    phrases = ["Electricity is gone", "There is no power supply", "Bijli chali gayi hai",
               "Power supply stopped", "Power outage", "Electricity cut", "No electricity",
               "वीज गेली आहे", "बिजली चली गई है", "Our power is out"]
    suffixes = ["across this road", "in our area", "for all residents", "near the school",
                "in the neighbourhood", "on our street", "please help", "on this block",
                "throughout the locality", "even at the shops"]
    def batch(i):
        return submit(i, phrases[i%10]+" "+suffixes[i//10], date=start+timedelta(minutes=i%10))
    with ThreadPoolExecutor(max_workers=10) as pool:
        ids = list(pool.map(batch, range(100)))
    with sessions() as db:
        assert len(set(ids)) == 100
        assert db.query(Member.incident_id).distinct().count() == 1
        assert db.query(Member).filter_by(state="automatic").count() == 99
        root = db.get(Member, ids[0]).incident_id
        assert db.query(Complaint).filter_by(status="assigned").count() == 100
    incidents.process(ids[0])
    with sessions() as db:
        assert db.query(Decision).count() == 100
    print("PASS A/F: 100 reports, 100 citizens, 10 workers, one group, replay safe")
    a = submit(101, "A pipeline is leaking near our school", address="Ramnagar", pipe=True)
    b = submit(102, "Water continuously flowing near Jay Chowk",19.1504,"Jay Chowk",pipe=True,longitude=77.3102)
    with sessions() as db:
        m = db.get(Member,b)
        assert m.incident_id == db.get(Member,a).incident_id and 49 <= m.evidence["distanceM"] <= 51
    print("PASS B: different locality names, 50 metres")
    yesterday = submit(103, phrases[0],date=start-timedelta(days=1))
    distant = submit(104, phrases[0],20.13,"Hill Colony")
    uncertain = submit(105, phrases[1],None)
    with sessions() as db:
        for cid in (yesterday,distant):
            assert db.get(Member,cid).state == "separate" and db.get(Member,cid).incident_id != root
        assert db.get(Member,uncertain).state == "review"
    print("PASS C/D/E: next day, distant location, missing coordinates")
    endpoint = "/api/staff/cases/"+uncertain+"/incident"
    check(water.get(endpoint),403)
    def decision(action):
        r = check(power.get(endpoint))
        payload = dict(action=action,**{k:r[k] for k in ("incident","candidate","revision")})
        check(power.post(endpoint,json=payload))
        check(power.post(endpoint,json=payload),409)
    decision("link")
    assert len(check(power.get(endpoint))["ids"]) == 101
    decision("separate")
    details = check(power.get(endpoint))
    assert len(details["history"])==3 and details["ids"] == [uncertain]
    assert "Synthetic Citizen" not in str(details)
    print("PASS staff review, separation, audit, stale requests, department isolation")
    x = submit(106,phrases[0],18.1,asset="FEEDER-A")
    y = submit(107,phrases[0],18.1,asset="FEEDER-B")
    with sessions() as db:
        assert db.get(Member,x).incident_id != db.get(Member,y).incident_id
    with patch.object(incident_match.get_settings(),"incident_embedding_url","http://localhost:1/api/embed"), \
         patch.object(incident_match,"embed",side_effect=TimeoutError):
        z = submit(108,phrases[0],18.6,date=None)
    with sessions() as db:
        assert db.get(Member,z).state == "separate"
    print("PASS infrastructure conflict and embedding outage")
    # Exercise the Qwen client and cosine path with a synthetic model response.
    def fake_embed(client, url, json, **kwargs):
        assert json["model"] == incident_match.MODEL
        assert "Citizen" not in json["input"] and "Sahil" not in json["input"]
        return httpx.Response(200, request=httpx.Request("POST", url), json={
            "model": incident_match.MODEL, "embeddings":[[0.6,0.8]+[0.]*1022]})
    with patch.object(incident_match.get_settings(),"incident_embedding_url","http://localhost:1/api/embed"), \
         patch.object(httpx.Client, "post", fake_embed):
        first = submit(109,"Electricity is gone at Sahil Nagar",18.2)
        second = submit(110,"There is no power supply at Sahil Nagar",18.2)
    with sessions() as db:
        result = db.get(Member,second)
        assert result.incident_id == db.get(Member,first).incident_id
        assert result.evidence["method"] == "qwen" and result.evidence["semantic"] == 1
        assert db.query(Complaint).count()==110
    print("PASS simulated Qwen 1024-dimensional response and cosine scoring")


if __name__=="__main__":
    run()
