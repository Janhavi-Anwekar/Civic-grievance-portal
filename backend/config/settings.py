from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "JanSetu Civic Grievance Portal API"
    app_version: str = "0.1.0-phase1"
    api_prefix: str = "/api"
    cors_origins: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost",
        "http://127.0.0.1",
    ]

    # Validation limits
    min_description_length: int = 15
    max_description_length: int = 3000
    max_title_length: int = 200
    max_full_name_length: int = 120
    max_address_length: int = 300

    model_config = SettingsConfigDict(
        env_file=".env",
        env_prefix="CIVIC_API_",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()
