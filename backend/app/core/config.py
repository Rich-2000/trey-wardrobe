"""Application settings, loaded from environment variables / .env."""
import os
from functools import lru_cache
from pathlib import Path
from typing import Annotated, List

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    # backend/.env is read wherever the API is started from (repo root, backend/ or Docker).
    model_config = SettingsConfigDict(
        env_file=(str(Path(__file__).resolve().parents[2] / ".env"), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Trey Wardrobe API"
    ENV: str = "development"  # development | production

    # --- MongoDB Atlas ---
    MONGODB_URI: str = "mongodb://localhost:27017"
    MONGODB_DB: str = "trey_wardrobe"
    MONGO_MAX_POOL_SIZE: int = 50
    MONGO_MIN_POOL_SIZE: int = 5
    MONGO_MAX_IDLE_MS: int = 60_000
    MONGO_SERVER_SELECTION_TIMEOUT_MS: int = 8_000

    # --- Security ---
    JWT_SECRET: str = Field(default="change-me-in-production-use-64-random-chars", min_length=32)
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_MINUTES: int = 60 * 8
    # NoDecode: accept "a,b" as well as a JSON list (the splitting is done by split_origins below)
    CORS_ORIGINS: Annotated[List[str], NoDecode] = ["http://localhost:3000"]
    TRUSTED_PROXY_COUNT: int = 1  # number of reverse proxies in front (for X-Forwarded-For)

    # Brute-force protection
    LOGIN_MAX_ATTEMPTS: int = 5
    LOGIN_LOCKOUT_MINUTES: int = 15

    # Rate limits (requests per window, per client IP)
    RATE_LIMIT_DEFAULT: str = "120/60"  # 120 requests / 60 s
    RATE_LIMIT_AUTH: str = "10/60"
    RATE_LIMIT_ORDERS: str = "15/60"
    RATE_LIMIT_UPLOAD: str = "30/60"

    # Uploads
    MAX_UPLOAD_MB: int = 5

    # --- Initial admin (created on first boot if no admin exists) ---
    ADMIN_EMAIL: str = "admin@treywardrobe.com"
    ADMIN_PASSWORD: str = ""  # leave empty to skip; use scripts/create_admin.py instead
    ADMIN_NAME: str = "Trey"
    # Single-owner mode: on every boot, any admin account other than ADMIN_EMAIL is removed,
    # so the database only ever holds this one login.
    ADMIN_SINGLE: bool = True

    # --- Store defaults (editable later from the admin dashboard) ---
    MOMO_NUMBER: str = "0240000000"
    MOMO_NAME: str = "Trey Wardrobe"
    SEED_FALLBACK_PRODUCTS: bool = True

    # --- New-order alerts to Trey (email via Gmail SMTP, SMS via Arkesel) ---
    # Each channel is switched on simply by filling in its credentials; leave blank to disable.
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 465  # 465 = SSL, 587 = STARTTLS
    SMTP_USERNAME: str = ""  # the full Gmail address that sends the alerts
    SMTP_PASSWORD: str = ""  # a 16-character Google *App Password*, not the normal Gmail password
    SMTP_FROM_NAME: str = "Trey Wardrobe"
    SMTP_TIMEOUT: int = 20
    # Who receives the email (comma-separated). Empty = ADMIN_EMAIL.
    ORDER_ALERT_EMAILS: Annotated[List[str], NoDecode] = []
    # Optional: send email over HTTPS through Brevo instead of SMTP. Use this when the host
    # blocks outgoing mail ports (465/587), as many cloud hosts do on their lower plans.
    BREVO_API_KEY: str = ""
    # Sender address for Brevo; it must be verified in Brevo (Senders). Empty = SMTP_USERNAME.
    ALERT_FROM_EMAIL: str = ""

    ARKESEL_API_KEY: str = ""
    ARKESEL_SENDER_ID: str = "TreyWardrob"  # must be registered and approved on Arkesel; max 11 characters
    ARKESEL_URL: str = "https://sms.arkesel.com/api/v2/sms/send"
    # Ghana numbers that receive the SMS (comma-separated), e.g. 0241234567,0551234567
    ORDER_ALERT_PHONES: Annotated[List[str], NoDecode] = []

    # Order confirmation to the customer (email if they gave one, SMS to their phone).
    # Uses the same email and Arkesel settings as Trey's alerts.
    CUSTOMER_CONFIRMATION_EMAIL: bool = True
    CUSTOMER_CONFIRMATION_SMS: bool = True

    # Send order alerts before the checkout response returns, instead of in the background.
    # Serverless hosts (Vercel) may pause the app once a response is sent, which can cut off
    # background work, so this switches on automatically there (Vercel sets VERCEL=1).
    ALERTS_INLINE: bool = Field(default_factory=lambda: bool(os.environ.get("VERCEL")))
    ALERTS_INLINE_TIMEOUT: int = 20  # seconds the checkout waits for email/SMS at most

    # Public storefront address, used for the "open in admin" link in alerts. Empty = first CORS origin.
    SITE_URL: str = ""

    @field_validator("ORDER_ALERT_EMAILS", "ORDER_ALERT_PHONES", mode="before")
    @classmethod
    def split_list(cls, v):
        if isinstance(v, str):
            return [x.strip() for x in v.replace(";", ",").split(",") if x.strip()]
        return v

    @field_validator("ARKESEL_SENDER_ID")
    @classmethod
    def sender_id_length(cls, v: str) -> str:
        v = v.strip()
        if len(v) > 11:
            raise ValueError("ARKESEL_SENDER_ID must be 11 characters or fewer")
        return v

    @field_validator("SMTP_PASSWORD")
    @classmethod
    def strip_app_password(cls, v: str) -> str:
        return v.replace(" ", "")  # Google shows App Passwords in groups of four

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def split_origins(cls, v):
        if isinstance(v, str):
            if v.strip().startswith("["):
                import json

                return json.loads(v)
            return [o.strip() for o in v.split(",") if o.strip()]
        return v

    @property
    def is_production(self) -> bool:
        return self.ENV.lower() == "production"

    @model_validator(mode="after")
    def production_guards(self):
        if self.is_production:
            if self.JWT_SECRET.startswith(("change-me", "replace-with")):
                raise ValueError("JWT_SECRET must be set to a long random value when ENV=production")
            if any(o.startswith("http://localhost") or o.startswith("http://127.") for o in self.CORS_ORIGINS):
                raise ValueError("CORS_ORIGINS must list your real https:// shop address when ENV=production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
