"""Explicit address lookup for the single-process local portal."""
from collections import OrderedDict
from threading import Lock
from time import monotonic
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from config.settings import get_settings

router = APIRouter(prefix="/maps", tags=["Complaint location"])
_cache = OrderedDict()
_lock = Lock()
_next_request = 0.0


class MapPoint(BaseModel):
    model_config = ConfigDict(extra="forbid")
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lon: float = Field(ge=-180, le=180, allow_inf_nan=False)
    language: Literal["en", "hi", "mr"]


@router.post("/address")
def address(point: MapPoint):
    global _next_request
    key = (round(point.lat, 4), round(point.lon, 4), point.language)
    with _lock:
        if key in _cache:
            _cache.move_to_end(key)
            return {"address": _cache[key]}
        if monotonic() < _next_request:
            raise HTTPException(429, "Retry shortly", headers={"Retry-After": "2"})
        _next_request = monotonic() + 1.1
    try:
        response = httpx.get(get_settings().map_reverse_url, params={
            "format": "jsonv2", "lat": key[0], "lon": key[1],
            "accept-language": point.language + ",en", "addressdetails": 0,
        }, headers={"User-Agent": "CivicResolve/1.0 (civic issue reporting prototype)"}, timeout=8)
        response.raise_for_status()
        result = response.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Address lookup unavailable") from None
    label = result.get("display_name") if isinstance(result, dict) else None
    if not isinstance(label, str) or len(label.strip()) < 3:
        raise HTTPException(404, "Address unavailable")
    label = " ".join(label.split())
    with _lock:
        _cache[key] = label
        if len(_cache) > 256:
            _cache.popitem(last=False)
    return {"address": label}
