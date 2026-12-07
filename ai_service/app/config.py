from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class AISettings(BaseSettings):
    VISION_BACKEND: str = "auto"  # auto | yolo | gemini | openai | fallback
    YOLO_MODEL_PATH: str = ""

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"

    LLM_PROVIDER: str = "auto"  # auto | gemini | openai | fallback
    LLM_API_KEY: str = ""
    LLM_MODEL: str = "gpt-4o-mini"
    LLM_BASE_URL: str = "https://api.openai.com/v1"

    CONFIDENCE_HIGH_THRESHOLD: float = 0.85
    CONFIDENCE_LOW_THRESHOLD: float = 0.60

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


@lru_cache
def get_ai_settings() -> AISettings:
    return AISettings()
