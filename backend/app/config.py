from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env."""

    app_name: str = "Bubu & Dudu Land API"
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    frontend_url: str = "http://localhost:5173"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def stripe_enabled(self) -> bool:
        key = self.stripe_secret_key.strip()
        return bool(key) and key.startswith("sk_")


@lru_cache
def get_settings() -> Settings:
    return Settings()
