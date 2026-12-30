from functools import lru_cache
from typing import List, Literal, Optional
from urllib.parse import quote_plus
from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "CivicResolve Civic Grievance Portal API"
    map_reverse_url: str = "https://nominatim.openstreetmap.org/reverse"
    app_version: str = "0.3.0-phase2b"
    api_prefix: str = "/api"
    environment: Literal["development", "staging", "production"] = "development"

    cors_origins: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost",
        "http://127.0.0.1",
    ]
    trusted_proxy_ips: List[str] = ["127.0.0.1", "::1"]

    # PostgreSQL configuration (loaded from environment / backend/.env; never hardcoded)
    database_url: Optional[str] = None
    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "jansetu_db"
    postgres_user: str = "postgres"
    postgres_password: Optional[str] = None

    # Authentication, Session & OTP Security
    auth_secret: Optional[str] = None
    session_cookie_name: str = "jansetu_session"
    session_ttl_minutes: int = 480
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"

    otp_expiry_seconds: int = 300
    otp_max_attempts: int = 5
    otp_resend_cooldown_seconds: int = 60
    otp_max_resends_per_hour: int = 5
    login_max_failures: int = 5
    login_lockout_seconds: int = 300

    # SMS / Dev OTP configuration
    sms_provider: Literal["none", "http_webhook"] = "none"
    sms_webhook_url: Optional[str] = None
    sms_api_key: Optional[str] = None
    enable_dev_otp: bool = False
    dev_otp_log_path: str = ".dev_otp.log"

    # Validation limits
    min_description_length: int = 15
    max_description_length: int = 3000
    max_title_length: int = 200
    max_full_name_length: int = 120
    max_address_length: int = 300

    # Pending guest complaint submissions
    pending_submission_expiry_seconds: int = 900

    # Incident matching defaults and calibration notes in INCIDENTS.md.
    incident_radius_m: float = Field(default=150, ge=10, le=5000)
    incident_window_minutes: int = Field(default=180, ge=10, le=720)
    incident_semantic_floor: float = Field(default=0.78, ge=0, le=1)
    incident_auto_score: float = Field(default=0.86, ge=0, le=1)
    incident_review_score: float = Field(default=0.60, ge=0, le=1)
    incident_embedding_url: str | None = None
    incident_embedding_key: SecretStr | None = None

    # Remote AI services (external machines only; never run local models here)
    whisper_api_url: Optional[str] = None
    whisper_api_key: Optional[str] = None
    qwen_api_url: Optional[str] = None
    qwen_api_key: Optional[str] = None
    qwen_model: str = "qwen3.5:4b"
    ai_request_timeout_seconds: int = 45

    hotspot_key: Optional[SecretStr] = Field(default=None, validation_alias="GRIEVANCE_AI_HOTSPOT_ANALYSIS_KEY")
    historical_dev_mode: bool = Field(default=False, validation_alias="GRIEVANCE_AI_HISTORICAL_DEV_MODE")
    historical_sync_key: Optional[SecretStr] = Field(default=None, validation_alias="GRIEVANCE_AI_HISTORICAL_SYNC_KEY")
    historical_retrieval_key: Optional[SecretStr] = Field(default=None, validation_alias="GRIEVANCE_AI_HISTORICAL_RETRIEVAL_KEY")
    rag_retrieval_key: Optional[SecretStr] = Field(default=None, validation_alias="GRIEVANCE_AI_RAG_RETRIEVAL_KEY")
    rag_retrieval_timeout_seconds: float = Field(default=8, gt=0, le=60)
    rag_sync_key: Optional[SecretStr] = Field(default=None, validation_alias="GRIEVANCE_AI_RAG_SYNC_KEY")
    rag_connect_timeout_seconds: float = Field(default=5, gt=0)
    rag_read_timeout_seconds: float = Field(default=30, gt=0)
    ai_base_url: Optional[str] = None
    ai_api_key: Optional[SecretStr] = None
    ai_connect_timeout_seconds: float = Field(default=10, gt=0)
    ai_read_timeout_seconds: float = Field(default=150, gt=0)

    model_config = SettingsConfigDict(
        env_file=".env",
        env_prefix="CIVIC_API_",
        extra="ignore",
    )

    def get_database_url(self) -> str:
        if self.database_url and self.database_url.strip():
            return self.database_url.strip()

        if not self.postgres_password:
            raise RuntimeError(
                "Database credentials are not configured. Set CIVIC_API_DATABASE_URL "
                "or CIVIC_API_POSTGRES_PASSWORD in backend/.env."
            )

        encoded_user = quote_plus(self.postgres_user)
        encoded_password = quote_plus(self.postgres_password)
        return (
            f"postgresql+psycopg://{encoded_user}:{encoded_password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
        )

    def get_auth_secret(self) -> str:
        if not self.auth_secret or len(self.auth_secret.strip()) < 32:
            raise RuntimeError(
                "CIVIC_API_AUTH_SECRET must be configured (at least 32 chars) in backend/.env."
            )
        return self.auth_secret.strip()


@lru_cache
def get_settings() -> Settings:
    return Settings()
