"""Windows staff-only rehearsal. From backend run python -m scripts.staff_demo
or add --verify for disposable transfer and renewal tests. No live .env is needed.
Use a private browser profile, fictional data and a separate demo authenticator entry.
Stop with Ctrl+C. The demo database is temporary and rebuilt on every run.
"""
import argparse
import os
import re
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
from contextlib import contextmanager

ROOT = Path(__file__).resolve().parents[2]
HOST = "127.0.0.1"
PORT = 8765


@contextmanager
def cluster(tmp):
    tools = Path(os.environ.get("JANSETU_PG_BIN", r"C:\Program Files\PostgreSQL\18\bin"))
    data = tmp / "pg"
    password = secrets.token_hex(32)
    name = "staff_demo_" + secrets.token_hex(6)
    with socket.socket() as sock:
        sock.bind((HOST, 0))
        port = str(sock.getsockname()[1])

    def pg(tool, *args):
        subprocess.run([tools / (tool + ".exe"), *args], check=True,
                       stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                       env={**os.environ, "PGPASSWORD":password, "PGCONNECT_TIMEOUT":"5"})

    pwfile = tmp / "initial"
    pwfile.write_text(password + "\n")
    pg("initdb", "-U", "demo", "-D", data, "-A", "scram-sha-256",
       "--pwfile=" + str(pwfile), "--no-sync", "--locale=C", "-E", "UTF8")
    pwfile.unlink()
    pg("pg_ctl", "-D", data, "-l", tmp / "server.log", "-o", f"-h {HOST} -p {port}", "-w", "start")
    try:
        pg("createdb", "-h", HOST, "-p", port, "-U", "demo", name)
        yield f"postgresql+psycopg://demo:{password}@{HOST}:{port}/{name}"
    finally:
        pg("pg_ctl", "-D", data, "-m", "fast", "-w", "stop")


def seed_cases(factory):
    from models.user import User
    from repositories.complaint_repository import create_complaint_for_user
    from schemas.complaint import ComplaintSubmissionRequest
    with factory.begin() as db:
        citizen = User(full_name="Demo Resident", mobile_number="9700000999")
        db.add(citizen)
        db.flush()
        for cid, dept, description in (
            ("SAMPLE-01", "water-supply", "A broken water pipe is leaking outside the sample school."),
            ("SAMPLE-02", "pwd", "A pothole blocks the entrance to the sample market."),
        ):
            request = ComplaintSubmissionRequest(description=description,
                location={"address":"Demo Road, Nanded"}, durationOfProblem="3 days",
                inputLanguage="en", preferredDepartmentId=dept)
            create_complaint_for_user(db, citizen.user_id, request, cid)


def serve(factory, tmp, smoke):
    from fastapi import FastAPI
    from api import admin, auth, officer, staff
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    for router in (admin.router, auth.router, officer.router, staff.router):
        app.include_router(router, prefix="/api")
    from fastapi.responses import FileResponse, Response
    from fastapi.staticfiles import StaticFiles
    from starlette.middleware.trustedhost import TrustedHostMiddleware
    from services.staff import NewStaff, provision
    import uvicorn

    origin = f"http://{HOST}:{PORT}"
    site = tmp / "site"
    subprocess.run(["node", "node_modules/vite/bin/vite.js", "build", "--outDir", str(site)],
                   cwd=ROOT, check=True, env={**os.environ, "VITE_API_BASE_URL":origin})
    # Strip remote font stylesheets and preconnects only in the temporary build.
    index = site / "index.html"
    html = re.sub(r'<link\b[^>]*https?://[^>]*>', '', index.read_text(encoding="utf8"), flags=re.I)
    index.write_text(html, encoding="utf8")
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=[HOST])

    @app.middleware("http")
    async def local_only(request, call_next):
        path = request.url.path
        if request.headers.get("origin", origin) != origin or request.headers.get("sec-fetch-site") == "cross-site":
            return Response(status_code=403)
        if path.rstrip("/").endswith("/recommendations"):
            return Response(status_code=403)
        if path.startswith("/api/") and not path.startswith((
                "/api/staff/", "/api/admin/", "/api/officer/", "/api/auth/me", "/api/auth/logout")):
            return Response(status_code=403)
        response = await call_next(request)
        response.headers["Content-Security-Policy"] = "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'"
        response.headers["Cache-Control"] = "no-store"
        return response

    app.mount("/assets", StaticFiles(directory=site / "assets"))

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        candidate = (site / path).resolve()
        if candidate.is_relative_to(site) and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(site / "index.html")

    seed_cases(factory)
    if smoke:
        from fastapi.testclient import TestClient
        from models.complaint import Complaint
        with factory() as db:
            assert db.query(Complaint).filter(Complaint.complaint_id.in_(["SAMPLE-01","SAMPLE-02"])).count() == 2
        assert any(origin in asset.read_text(encoding="utf8") for asset in (site / "assets").glob("*.js"))
        with TestClient(app, base_url=origin) as client:
            page = client.get("/staff")
            assert page.status_code == 200 and "fonts.googleapis.com" not in page.text
            assert "default-src 'self'" in page.headers["content-security-policy"]
            assert client.get("/api/staff/officers").status_code == 401
            assert client.get("/staff", headers={"host":"example.org"}).status_code == 400
            assert client.get("/staff", headers={"origin":"https://example.org"}).status_code == 403
            assert client.post("/api/auth/login/request-otp").status_code == 403
            assert client.post("/api/voice/upload").status_code == 403
        print("PASS local demo UI and API restrictions")
        return
    with factory() as db:
        invite = provision(db, NewStaff(fullName="Demo Administrator",
                           email="admin@example.org", mobileNumber="9700000910"))
    print("Synthetic staff rehearsal only. Use a private browser at", origin + "/staff")
    print("Temporary administrator:", invite["employee"])
    print("Private activation invitation (30 minutes):", invite["token"])
    uvicorn.run(app, host=HOST, port=PORT, proxy_headers=False, access_log=False)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    if not args.verify:
        with socket.socket() as probe:
            probe.bind((HOST, PORT))
    if not __debug__ or (not args.verify and not all(s.isatty() for s in (sys.stdin,sys.stdout,sys.stderr))):
        raise SystemExit("Use a private terminal with normal Python settings.")
    if Path.cwd() != ROOT / "backend":
        raise SystemExit("Run from backend.")
    # Isolate demo settings before importing the app, including migration configuration.
    for key in list(os.environ):
        if key.startswith(("CIVIC_API_", "GRIEVANCE_AI_", "PG")):
            os.environ.pop(key)
    with tempfile.TemporaryDirectory(prefix="jansetu_staff_") as directory:
        tmp = Path(directory)
        with cluster(tmp) as url:
            os.environ["CIVIC_API_DATABASE_URL"] = url
            os.environ["CIVIC_API_AUTH_SECRET"] = secrets.token_hex(32)
            from config.settings import Settings, get_settings
            Settings.model_config["env_file"] = None
            settings = get_settings()
            if settings.get_database_url() != url or settings.sms_provider != "none" or any((
                    settings.ai_base_url, settings.whisper_api_url, settings.qwen_api_url)):
                raise SystemExit("Unsafe demo configuration.")
            from alembic import command
            from alembic.config import Config
            command.upgrade(Config("alembic.ini"), "head")
            from db.session import get_engine, get_session_factory
            from main import app
            try:
                factory = get_session_factory()
                if args.verify:
                    import runpy
                    runpy.run_path("tests/staff_transfer_renewal.py")["verify"](app, factory)
                serve(factory, tmp, args.verify)
            finally:
                get_engine().dispose()


if __name__ == "__main__":
    main()
