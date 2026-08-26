"""Application settings.

All runtime configuration comes from environment variables (12-factor),
optionally loaded from a local `.env` file. Secrets are never logged.
See `.env.example` at the repository root for the full catalogue.
"""

from __future__ import annotations

from functools import lru_cache

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Strongly-typed application settings."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # --- AEMET source ------------------------------------------------------
    aemet_api_key: SecretStr = Field(default=SecretStr(""), alias="AEMET_API_KEY")
    aemet_base_url: str = Field(
        default="https://opendata.aemet.es/opendata/api", alias="AEMET_BASE_URL"
    )
    aemet_source_tz: str = Field(default="UTC", alias="AEMET_SOURCE_TZ")
    aemet_timeout_seconds: float = Field(default=30.0, alias="AEMET_TIMEOUT_SECONDS")

    # --- Storage -----------------------------------------------------------
    database_url: str = Field(default="sqlite+aiosqlite:///./data/aemet.db", alias="DATABASE_URL")

    # --- Cache / staleness (ADR-0004) ---------------------------------------
    cache_ttl_historical_hours: int = Field(default=24, alias="CACHE_TTL_HISTORICAL_HOURS")
    cache_ttl_recent_minutes: int = Field(default=15, alias="CACHE_TTL_RECENT_MINUTES")

    # --- Upstream protection ------------------------------------------------
    # Burst capacity kept small: AEMET rate-limits bursts (HTTP 429) far below
    # a 5-request spike, so the bucket intentionally serialises short bursts.
    rate_limit_capacity: int = Field(default=2, alias="RATE_LIMIT_CAPACITY")
    rate_limit_rate_per_second: float = Field(default=0.5, alias="RATE_LIMIT_RATE_PER_SECOND")

    # --- Background sync ----------------------------------------------------
    scheduler_enabled: bool = Field(default=True, alias="SCHEDULER_ENABLED")
    scheduler_interval_minutes: int = Field(default=30, alias="SCHEDULER_INTERVAL_MINUTES")
    scheduler_recent_window_hours: int = Field(default=48, alias="SCHEDULER_RECENT_WINDOW_HOURS")

    # --- API behaviour --------------------------------------------------------
    cors_origins: str = Field(
        default="http://localhost:5173,http://127.0.0.1:5173", alias="CORS_ORIGINS"
    )
    admin_sync_token: SecretStr = Field(default=SecretStr(""), alias="ADMIN_SYNC_TOKEN")

    # --- Logging ---------------------------------------------------------------
    log_level: str = Field(default="INFO", alias="LOG_LEVEL")
    log_format: str = Field(default="text", alias="LOG_FORMAT")

    @property
    def cors_origin_list(self) -> list[str]:
        """CORS origins as a list (config string is comma-separated)."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return the cached application settings instance."""
    return Settings()
