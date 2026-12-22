from datetime import datetime, timezone
import logging
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from config.settings import Settings, get_settings
from db.session import get_engine
from schemas.complaint import HealthResponse

router = APIRouter(tags=["Health"])
logger = logging.getLogger(__name__)


@router.get("/health", response_model=HealthResponse)
def health_check(settings: Settings = Depends(get_settings)) -> HealthResponse:
    db_status = "unavailable"
    try:
        engine = get_engine()
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        db_status = "connected"
    except (SQLAlchemyError, RuntimeError) as exc:
        logger.warning("Health check DB unavailable (%s).", type(exc).__name__)

    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        database=db_status,
        timestamp=datetime.now(timezone.utc).isoformat(),
    )
