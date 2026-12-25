"""Settings, all from environment variables starting with DENTAL_.

DENTAL_DB_PATH        database file                                  default db/dental.db
DENTAL_FILES_DIR      X-rays and photos, never inside the web root   default db/files
DENTAL_SECURE_COOKIE  0 only for local development without HTTPS      default 1
DENTAL_PORTAL_SECRET  32+ random characters that sign patient links;  default none = patient portal off
DENTAL_SITE_URL       https://clinic.example.com, for patient links  default the address staff are using
DENTAL_SIGNUP         1 lets new clinics register themselves,         default 0
                      until the switch on the admin page is used
DENTAL_TRIAL_DAYS     free days for a clinic that registers itself    default 30
DENTAL_DEV            1 shows the interactive API docs at /api/docs   default 0
"""
import os
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PAKISTAN = timezone(timedelta(hours=5))


def now() -> datetime:
    """Clinic local time, the same clock the database uses."""
    return datetime.now(PAKISTAN)


def _flag(name: str, default: bool) -> bool:
    value = os.environ.get(name, "").strip().lower()
    if value not in ("", "0", "1", "true", "false"):
        raise ValueError(f"{name} must be 0 or 1")
    return default if not value else value in ("1", "true")


@dataclass(frozen=True)
class Settings:
    db_path: Path = ROOT / "db" / "dental.db"
    files_dir: Path = ROOT / "db" / "files"
    web_dir: Path = ROOT / "web" / "dist"
    secure_cookie: bool = True
    dev: bool = False
    portal_secret: str | None = None
    site_url: str | None = None
    logins_per_minute: int = 10  # per IP address
    signup: bool = False
    trial_days: int = 30
    signups_per_hour: int = 10  # per IP address, refused tries included
    portal_opens_per_minute: int = 300  # high: phones on one mobile network share an address; links cannot be guessed

    def __post_init__(self):
        if self.portal_secret is not None and len(self.portal_secret) < 32:
            raise ValueError("DENTAL_PORTAL_SECRET must be at least 32 characters")
        if not 1 <= self.trial_days <= 365:
            raise ValueError("DENTAL_TRIAL_DAYS must be 1 to 365")

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            db_path=Path(os.environ.get("DENTAL_DB_PATH") or cls.db_path),
            files_dir=Path(os.environ.get("DENTAL_FILES_DIR") or cls.files_dir),
            secure_cookie=_flag("DENTAL_SECURE_COOKIE", True),
            dev=_flag("DENTAL_DEV", False),
            signup=_flag("DENTAL_SIGNUP", False),
            trial_days=int(os.environ.get("DENTAL_TRIAL_DAYS") or cls.trial_days),
            portal_secret=os.environ.get("DENTAL_PORTAL_SECRET") or None,
            site_url=os.environ.get("DENTAL_SITE_URL") or None,
        )
