from functools import lru_cache
from typing import Literal

from pydantic import SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", case_sensitive=False)

    app_name: str = "Inventory API"
    app_env: Literal["development", "test", "production"] = "development"
    database_url: str = "mssql+pyodbc://inventory_app:change-me@localhost:1433/inventory?driver=ODBC+Driver+18+for+SQL+Server&TrustServerCertificate=yes"
    jwt_secret_key: SecretStr = SecretStr("")
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    frontend_origins: list[str] = ["http://localhost:5173"]
    cookie_secure: bool = False
    max_request_bytes: int = 1_048_576
    rate_limit: str = "60/minute"

    @field_validator("jwt_algorithm")
    @classmethod
    def only_hmac_sha256(cls, value: str) -> str:
        if value != "HS256":
            raise ValueError("Only HS256 is configured; use a managed asymmetric key for other algorithms")
        return value

    @model_validator(mode="after")
    def validate_production_secrets(self):
        secret = self.jwt_secret_key.get_secret_value()
        if self.app_env == "production":
            if len(secret.encode()) < 32 or secret in {"change-me", "secret", ""} or secret.startswith("replace-with-"):
                raise ValueError("JWT_SECRET_KEY must contain at least 32 non-default bytes in production")
            if not self.cookie_secure:
                raise ValueError("COOKIE_SECURE must be true in production")
        elif not secret:
            raise ValueError("JWT_SECRET_KEY must be set; generate one with: python -c \"import secrets; print(secrets.token_urlsafe(48))\"")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
