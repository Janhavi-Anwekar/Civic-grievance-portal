import logging
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware
from services.escalation import lifespan
from api.admin import router as admin_router
from api.staff import router as staff_router
from api.demo_history import router as demo_history_router
from api.auth import router as auth_router
from api.complaints import router as complaints_router
from api.followups import router as followups_router
from api.disputes import router as disputes_router
from api.maps import router as maps_router
from api.health import router as health_router
from api.officer import router as officer_router
from api.voice import router as voice_router
from config.settings import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

app = FastAPI(
    lifespan=lifespan,
    title=settings.app_name,
    version=settings.app_version,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept", "X-CSRF-Token"],
)
# Trust X-Forwarded-For only from the explicitly configured local Nginx proxy IP(s).
app.add_middleware(
    ProxyHeadersMiddleware,
    trusted_hosts=settings.trusted_proxy_ips,
)


@app.exception_handler(SQLAlchemyError)
def sqlalchemy_exception_handler(_request: Request, exc: SQLAlchemyError) -> JSONResponse:
    logger.error("Unhandled database error (%s).", type(exc).__name__)
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": "Database storage is currently unavailable. Please try again later."},
    )


@app.exception_handler(RuntimeError)
def runtime_config_exception_handler(_request: Request, exc: RuntimeError) -> JSONResponse:
    logger.error("Configuration/runtime error (%s).", type(exc).__name__)
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": "Backend configuration is unavailable."},
    )


app.include_router(health_router)
app.include_router(maps_router, prefix=settings.api_prefix)
app.include_router(staff_router, prefix=settings.api_prefix)
app.include_router(demo_history_router, prefix=settings.api_prefix)
app.include_router(auth_router, prefix=settings.api_prefix)
app.include_router(followups_router, prefix=settings.api_prefix)
app.include_router(disputes_router, prefix=settings.api_prefix)
app.include_router(complaints_router, prefix=settings.api_prefix)
app.include_router(officer_router, prefix=settings.api_prefix)
app.include_router(admin_router, prefix=settings.api_prefix)
app.include_router(voice_router, prefix=settings.api_prefix)
