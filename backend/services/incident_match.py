"""Incident evidence. Only allowlisted problem words can leave the backend."""
from datetime import timedelta, timezone
from difflib import SequenceMatcher
from functools import lru_cache
import math
import re

import httpx

from config.settings import get_settings
from services.hotspots import normalize
from services.resolutions import PROBLEMS

IST = timezone(timedelta(hours=5, minutes=30))
MODEL = "qwen3-embedding:0.6b"
# Closed problem vocabulary. Never send arbitrary addresses, identifiers or prose.
WORDS = set("""
power electricity current light supply lights stopped out cut blackout outage gone down no without
since unavailable failed failure off interrupted interruption lost working not has been there is
streetlight street transformer voltage fluctuating low high damaged cable wire spark
bijli chali gayi hai band nahi aa rahi batti gul gai
वीज बिजली बत्ती गुल बंद नाही नहीं गई गेली खंडित विद्युत पुरवठा आपूर्ति है आहे
water pipeline pipe leak leakage leaking broken burst flowing flooding flooded overflowing
पाणी पानी पाइप पाइपलाइन गळती रिसाव बह रहा वाहत फुटली
road pothole potholes hole drainage sewer blocked garbage waste collection footpath damaged
रस्ता सड़क खड्डा गड्ढा कचरा नाला
""".split())


def concept(case):
    t = normalize(case.description)
    if re.search(r"\b(street ?lights?|lamp)\b|पथदिव|स्ट्रीट लाइट", t):
        return "streetlight"
    if re.search(r"\b(voltage|sparks?|electrocution|wires?|shock)\b|करंट|झटका", t):
        return "hazard"
    if (re.search(r"\b(electricity|power|blackout|bijli|batti)\b|बिजली|वीज|बत्ती", t) and
            re.search(r"\b(no|lost|without|gone|unavailable|outage|blackout|stopped|off|out|cut|interrupted|down|chali|gul|band|nahi)\b|गुल|गेली|गई|खंडित|बंद|नाही|नहीं", t)):
        return "outage"
    if re.search(r"pipe|water|पाइप|पाणी|पानी", t) and re.search(r"leak|burst|flowing|गळती|रिसाव|फुटली|बह रहा|वाहत", t):
        return "leak"
    return None


def projection(case):
    words = [w for w in re.findall(r"[a-z]+|[\u0900-\u097f]+", normalize(case.description)) if w in WORDS]
    return " ".join(words[:64]) if len(set(words)) >= 2 else ""


@lru_cache(maxsize=512)
def embed(text, url):
    """Existing model via an operator-configured Ollama-compatible embed URL."""
    cfg = get_settings()
    headers = {}
    if cfg.incident_embedding_key:
        headers["Authorization"] = "Bearer " + cfg.incident_embedding_key.get_secret_value()
    with httpx.Client(timeout=httpx.Timeout(6, connect=2), trust_env=False) as client:
        response = client.post(url, json={"model": MODEL, "input": text}, headers=headers)
        response.raise_for_status()
        data = response.json()
    if data.get("model") != MODEL or len(data["embeddings"]) != 1:
        raise ValueError("Unexpected embedding response")
    v = data["embeddings"][0]
    if len(v) != 1024 or not all(type(x) in (int, float) and math.isfinite(x) for x in v):
        raise ValueError("Invalid embedding")
    norm = math.hypot(*v)
    if not norm or not math.isfinite(norm):
        raise ValueError("Invalid magnitude")
    return [x / norm for x in v]


def semantic(a, b, x, y):
    left, right = concept(a), concept(b)
    if left and right and left != right:
        return 0, "conflict"
    if x.vector and y.vector:
        return min(1., max(0., sum(u*v for u,v in zip(x.vector, y.vector, strict=True)))), "qwen"
    if left and left == right:
        return .91, "concept"
    return (.68 if a.category_id and a.category_id == b.category_id else 0), "category"


def occurrence(case, member):
    if member.occurred_at:
        return member.occurred_at, "approximate" if member.approximate else "reported"
    when = case.created_at.astimezone(IST)
    duration = normalize(case.duration)
    delta = re.fullmatch(r"(?:for |last |past )?(\d{1,3})\s*(hours?|hrs?|minutes?|mins?|days?|तास|घंटे|मिनट|मिनिटे|दिन|दिवस)", duration)
    if delta:
        unit = delta[2]
        scale = 1440 if unit.startswith(("day","दिन","दिवस")) else 60 if unit.startswith(("h","तास","घंटे")) else 1
        return when - timedelta(minutes=int(delta[1])*scale), "approximate"
    text = duration + " " + normalize(case.description)
    clock = re.search(r"\b(1[012]|[1-9])(?::([0-5]\d))?\s*(am|pm)\b", text)
    if clock:
        guess = when.replace(hour=int(clock[1]) % 12 + 12*(clock[3]=="pm"),
                             minute=int(clock[2] or 0), second=0, microsecond=0)
        if re.search("yesterday|काल |कल ", text) or guess > when:
            guess -= timedelta(days=1)
        return guess, "approximate"
    return when, "submission"


def distance(x,y):
    lat, lon, other, lng = map(math.radians, (x.latitude, x.longitude, y.latitude, y.longitude))
    h = math.sin((lat-other)/2)**2 + math.cos(lat)*math.cos(other)*math.sin((lon-lng)/2)**2
    return 12742000 * math.asin(min(1, math.sqrt(h)))


def compare(a, b, x, y, cfg):
    if x.asset and y.asset and x.asset != y.asset:
        return None
    asset = bool(x.asset and x.asset == y.asset)
    meters = None
    if x.latitude is not None and y.latitude is not None:
        meters = distance(x,y)
        if meters > cfg.incident_radius_m:
            return None
        geo = 1 - .4*meters/cfg.incident_radius_m
        source = "map"
    else:
        city, other = normalize(a.location_city), normalize(b.location_city)
        if city and other and city != other:
            return None
        one, two = normalize(a.location_address), normalize(b.location_address)
        area = normalize(a.location_area)
        if a.location_ward and b.location_ward and normalize(a.location_ward) != normalize(b.location_ward):
            return None
        if one == two and len(one) >= 5 and len(one.split()) > 1:
            geo, source = .79, "address"
        elif area and area == normalize(b.location_area) and city == other:
            geo, source = .58, "locality"
        elif SequenceMatcher(None, one, two).ratio() >= .75 or len(set(one.split()) & set(two.split())) >= 2:
            geo, source = .5, "partial"
        elif asset:
            geo, source = .55, "asset"
        else:
            return None
    first, basis = occurrence(a,x)
    second, reference = occurrence(b,y)
    minutes = abs((first-second).total_seconds())/60
    if minutes > cfg.incident_window_minutes:
        return None
    temporal = 1 - .5*minutes/cfg.incident_window_minutes
    if "submission" in (basis,reference):
        temporal *= .6
    elif "approximate" in (basis,reference):
        temporal *= .93
    sem, method = semantic(a,b,x,y)
    if sem < .5:
        return None
    score = .45*sem + .30*geo + .25*temporal
    if asset:
        score += .05*(1-score)
    if score < cfg.incident_review_score:
        return None
    strong = (score >= cfg.incident_auto_score and sem >= cfg.incident_semantic_floor
              and method != "category" and "submission" not in (basis,reference)
              and not (a.location_city and b.location_city and normalize(a.location_city) != normalize(b.location_city))
              and (source == "map" or (source == "address" and asset)))
    return dict(score=round(score,4), semantic=round(sem,4), method=method, geo=round(geo,4),
                location=source, distanceM=round(meters) if meters is not None else None,
                temporal=round(temporal,4), minutes=round(minutes,1), basis=basis, reference=reference,
                sameAsset=asset, strong=strong)
