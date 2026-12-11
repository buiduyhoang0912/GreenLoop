from functools import lru_cache
import os
from typing import Any, List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "GreenLoop API"
    APP_VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: str = "development"

    DATABASE_URL: str = "sqlite:///./greenloop_local.db"

    JWT_SECRET_KEY: str = "greenloop-dev-secret-key-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    AI_SERVICE_URL: str = "http://localhost:8001"
    AI_SERVICE_TIMEOUT_SECONDS: float = 15.0
    GOOGLE_MAPS_API_KEY: str = ""
    CONFIDENCE_HIGH_THRESHOLD: float = 0.85
    CONFIDENCE_LOW_THRESHOLD: float = 0.60

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    UPLOAD_DIR: str = "uploads"
    MAX_UPLOAD_MB: int = 10

    # Optional Email (Gmail SMTP) & SMS Gateway configuration for OTP delivery
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_NAME: str = "GreenLoop Support"
    SMS_WEBHOOK_URL: str = ""
    SMS_API_KEY: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    def model_post_init(self, __context: Any) -> None:
        # On Vercel serverless functions, /var/task is read-only; fall back to /tmp for defaults.
        if os.environ.get("VERCEL"):
            if "DATABASE_URL" not in os.environ and self.DATABASE_URL == "sqlite:///./greenloop_local.db":
                self.DATABASE_URL = "sqlite:////tmp/greenloop_local.db"
            if "UPLOAD_DIR" not in os.environ and self.UPLOAD_DIR == "uploads":
                self.UPLOAD_DIR = "/tmp/uploads"

    @property
    def cors_origins_list(self) -> List[str]:
        origins = [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]
        for env_key in ("VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
            host = os.environ.get(env_key, "").strip()
            if host:
                origin = host if host.startswith("http") else f"https://{host}"
                if origin not in origins:
                    origins.append(origin)
        return origins


@lru_cache
def get_settings() -> Settings:
    return Settings()


def get_ai_service_url() -> str:
    """Resolve Vercel runtime binding AI_SERVICE_URL dynamically inside functions."""
    runtime_url = os.environ.get("AI_SERVICE_URL", "").strip()
    if runtime_url:
        return runtime_url
    return get_settings().AI_SERVICE_URL
