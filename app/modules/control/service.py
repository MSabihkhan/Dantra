"""The admin page: us looking after every clinic's plan. It never reads a clinic's patients."""
import secrets
import sqlite3
from datetime import timedelta

from app.core import config, security
from app.core.base import BaseService
from app.core.config import Settings
from app.core.errors import AppError
from app.core.permissions import Principal
from app.core.unit_of_work import UnitOfWork
from app.modules.clinic.service import ClinicService
from app.modules.control.repository import ControlRepository

LOCK_MINUTES = 15
SECONDS = "%Y-%m-%d %H:%M:%S"
NO_CLINIC = Principal(staff_id=None, clinic_id=0, role="admin")


def signup_open(con: sqlite3.Connection, settings: Settings) -> bool:
    """Our switch on the admin page; until it is used, what the server was started with."""
    with UnitOfWork(con, None) as uow:
        switch = uow.run("signup_setting")[0]["signup_open"]
    return settings.signup if switch is None else bool(switch)


def server_acting_for(clinic_id: int) -> Principal:
    return Principal(staff_id=None, clinic_id=clinic_id, role="owner")


class ControlService(BaseService[ControlRepository]):
    repository = ControlRepository

    # ----- Our own logins -----
    @staticmethod
    def save_admin(con: sqlite3.Connection, username: str, password: str) -> None:
        """Only from the server's command line. A new password ends every open session."""
        password_hash = security.hash_password(password)
        with UnitOfWork(con, NO_CLINIC, write=True) as uow:
            admin = uow.run("save_admin", username=username, password_hash=password_hash)[0]["id"]
            uow.run("revoke_admin_tokens", admin=admin, token=None)

    @staticmethod
    def login(con: sqlite3.Connection, username: str, password: str) -> tuple[str, dict]:
        with UnitOfWork(con, None) as uow:
            admin = next(iter(uow.run("admin_login", username=username)), None)
        matches = security.password_matches(admin and admin["password_hash"], password)
        now = config.now()
        if admin is None:
            raise AppError("bad_login")
        if admin["locked_until"] and admin["locked_until"] > now.strftime(SECONDS):
            raise AppError("locked")
        if not matches:
            with UnitOfWork(con, NO_CLINIC, write=True) as uow:
                lock_until = now + timedelta(minutes=LOCK_MINUTES)
                uow.run("admin_failed", admin=admin["id"], lock_until=lock_until.strftime(SECONDS))
            raise AppError("bad_login")
        token = secrets.token_urlsafe(32)
        expires = now + timedelta(hours=security.SESSION_HOURS)
        with UnitOfWork(con, NO_CLINIC, write=True) as uow:
            uow.run("admin_succeeded", admin=admin["id"])
            uow.run("add_admin_token", admin=admin["id"], token_hash=security.hash_token(token),
                    expires_at=expires.strftime(SECONDS))
        return token, {"username": admin["username"]}

    def logout(self) -> None:
        with self.write() as repo:
            repo.one("revoke_admin_tokens", admin=self.principal.user_id, token=self.principal.token_id)

    # ----- Clinics -----
    def clinics(self) -> list[dict]:
        with self.read() as repo:
            return [self._with_status(c) for c in repo.clinics()]

    @staticmethod
    def _with_status(clinic: dict) -> dict:
        return clinic | {"status": security.subscription_status(clinic["paid_until"], clinic["grace_days"])}

    def set_plan(self, clinic_id: int, plan: dict) -> dict:
        with UnitOfWork(self.con, server_acting_for(clinic_id), write=True) as uow:
            repo = ControlRepository(uow)
            before = repo.clinic(clinic_id)
            repo.one("set_subscription", **plan, limits=before["limits"])
            repo.log(self.principal.user_id, "plan", clinic_id, before={k: before[k] for k in plan}, after=plan)
            return self._with_status(repo.clinic(clinic_id))

    def reset_owner(self, clinic_id: int) -> dict:
        """A temporary password for the first active owner, who is signed out and must choose a new one."""
        with self.read() as repo:
            clinic = repo.clinic(clinic_id)
        if clinic["username"] is None:
            raise AppError("not_found", "This clinic has no owner who can log in.")
        password = secrets.token_urlsafe(12)
        with self.write() as repo:  # noted first: a reset that is not in the log must not happen
            repo.log(self.principal.user_id, "reset_owner", clinic_id, username=clinic["username"])
        ClinicService(self.con, server_acting_for(clinic_id), self.settings).reset_password(clinic["owner_id"], password)
        return {"username": clinic["username"], "temporary_password": password}

    # ----- Sign-up -----
    def signup(self) -> dict:
        return {"open": signup_open(self.con, self.settings)}

    def set_signup(self, is_open: bool) -> dict:
        with self.write() as repo:
            repo.one("set_signup", open=is_open)
            repo.log(self.principal.user_id, "signup", open=is_open)
        return self.signup()
