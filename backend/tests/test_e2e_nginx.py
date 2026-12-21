import httpx

NGINX_BASE = "http://localhost"
FRONTEND_ORIGIN = "http://localhost:5173"


def valid_payload() -> dict:
    return {
        "citizenSnapshot": {
            "fullName": "Aarav Deshmukh",
            "mobileNumber": "9800000001",
            "email": "citizen@example.com",
            "age": 34,
            "gender": "male",
            "residentialAddress": "Flat 204, Sahyadri Colony, Ward 12, Nanded",
            "preferredLanguage": "en",
        },
        "title": "Water pipeline leakage near colony gate",
        "description": "Drinking water has been leaking heavily from the main pipeline for 3 days.",
        "inputLanguage": "en",
        "location": {
            "address": "Near Sahyadri Colony Main Gate",
            "city": "Nanded",
            "area": "Sahyadri Colony",
            "wardNumber": "Ward 12",
        },
        "durationOfProblem": "3 days",
        "affectedCount": 45,
        "preferredDepartmentId": "water-supply",
        "attachments": [{"id": "att-1", "name": "leakage.jpg", "sizeLabel": "240 KB"}],
        "inputMethod": "text",
    }


def run_all_online_tests() -> None:
    headers = {"Origin": FRONTEND_ORIGIN}

    # 8. Nginx forwarding + Health + CORS preflight
    preflight = httpx.options(
        f"{NGINX_BASE}/api/complaints/submit",
        headers={
            "Origin": FRONTEND_ORIGIN,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type",
        },
    )
    assert preflight.status_code == 200, f"Preflight failed: {preflight.status_code}"
    assert preflight.headers.get("access-control-allow-origin") == FRONTEND_ORIGIN

    health = httpx.get(f"{NGINX_BASE}/health", headers=headers)
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    print("PASS 8a: Nginx /health & CORS preflight forwarding")

    # 1. Valid complaint submission through Nginx
    r1 = httpx.post(
        f"{NGINX_BASE}/api/complaints/submit", json=valid_payload(), headers=headers
    )
    assert r1.status_code == 201, r1.text
    d1 = r1.json()
    assert d1["success"] is True
    assert d1["complaintId"].startswith("CR-")
    assert "citizenSnapshot" not in d1
    assert d1.get("access-control-allow-origin") is None
    assert r1.headers.get("access-control-allow-origin") == FRONTEND_ORIGIN
    print(f"PASS 1: Valid submission via Nginx -> {d1['complaintId']}")

    # 2. Missing required fields
    p2 = valid_payload()
    del p2["citizenSnapshot"]["fullName"]
    del p2["location"]["city"]
    r2 = httpx.post(f"{NGINX_BASE}/api/complaints/submit", json=p2, headers=headers)
    assert r2.status_code == 422
    print("PASS 2: Missing required fields rejected with HTTP 422")

    # 3. Invalid phone number (10 digits starting with 1, and short phone)
    for bad_phone in ("12345", "1234567890"):
        p3 = valid_payload()
        p3["citizenSnapshot"]["mobileNumber"] = bad_phone
        r3 = httpx.post(f"{NGINX_BASE}/api/complaints/submit", json=p3, headers=headers)
        assert r3.status_code == 422, f"Expected 422 for {bad_phone}, got {r3.status_code}"
    print("PASS 3: Invalid phone numbers rejected with HTTP 422")

    # 4. Invalid email
    p4 = valid_payload()
    p4["citizenSnapshot"]["email"] = "invalid-email-format"
    r4 = httpx.post(f"{NGINX_BASE}/api/complaints/submit", json=p4, headers=headers)
    assert r4.status_code == 422
    print("PASS 4: Invalid email rejected with HTTP 422")

    # 5. Empty complaint description
    p5 = valid_payload()
    p5["description"] = "    "
    r5 = httpx.post(f"{NGINX_BASE}/api/complaints/submit", json=p5, headers=headers)
    assert r5.status_code == 422
    print("PASS 5: Empty complaint description rejected with HTTP 422")

    # 6. Excessively long complaint description (>3000 chars)
    p6 = valid_payload()
    p6["description"] = "X" * 3500
    r6 = httpx.post(f"{NGINX_BASE}/api/complaints/submit", json=p6, headers=headers)
    assert r6.status_code == 422
    print("PASS 6: Excessively long complaint rejected with HTTP 422")


if __name__ == "__main__":
    run_all_online_tests()
