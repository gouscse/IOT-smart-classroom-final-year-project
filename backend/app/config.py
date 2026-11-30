"""
Application settings loaded from environment / .env file.
All other modules import from here — never import os.environ directly.
"""
from __future__ import annotations

from typing import List
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Stored in .env as a comma-separated string; parsed into a list by validator.
    # Sensible LAN default allows local development and any device on the private network.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,*"

    database_url: str = "sqlite:///./smart_classroom.db"
    default_data_mode: str = "simulation"

    app_version: str = "0.1.0"
    app_title: str = "Smart Classroom API"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_cors(cls, v: object) -> object:
        """Accept either a comma-separated string or a list (e.g. JSON env)."""
        if isinstance(v, list):
            return ",".join(v)
        return v

    @property
    def cors_origins_list(self) -> List[str]:
        """Return cors_origins as a parsed list for use in middleware."""
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
