import secrets
import sqlite3
from datetime import timedelta

from app.core import config, security
from app.core.base import BaseService
from app.core.config import Settings
from app.core.errors import AppError, invalid
from app.core.permissions import Principal
from app.core.unit_of_work import UnitOfWork
from app.modules.auth.repository import AuthRepository

LOCK_MINUTES = 15
SECONDS = "%Y-%m-%d %H:%M:%S"


class AuthService(BaseService[AuthRepository]):
    repository = AuthRepository

    @classmethod
    def login(cls, con: sqlite3.Connection, settings: Settings, username: str, password: str,
              code: str | None) -> tuple[str, dict]:
        """Returns (session token, Me)."""
        with UnitOfWork(con, None) as uow:
            user = AuthRepository(uow).find_login(username)
        matches = security.password_matches(user and user["password_hash"], password)
        now = config.now()
        if user is None:
            raise AppError("bad_login")
        if user["locked_until"] and user["locked_until"] > now.strftime(SECONDS):
            raise AppError("locked")
        service = cls(con, Principal(staff_id=user["staff_id"], clinic_id=user["clinic_id"], role=user["role"],
                                     user_id=user["user_id"]), settings)
        if not matches:
            service._count_failure()
            raise AppError("bad_login")
        if not user["active"]:
            raise AppError("bad_login")
        step = None
        if user["two_step_enabled"]:
            if code is None:
                raise AppError("code_required")
            step = security.matching_step(user["two_step_secret"], code)
            if step is None:
                service._count_failure()
                raise AppError("bad_code")

        token = secrets.token_urlsafe(32)
        with service.write_account() as repo:
            if step is not None and not repo.use_code(user["user_id"], step):
                raise AppError("bad_code")
            repo.login_succeeded(user["user_id"])
            expires = now + timedelta(hours=security.SESSION_HOURS)
            repo.add_token(user["user_id"], security.hash_token(token), expires.strftime(SECONDS))
        return token, service.me()

    def _count_failure(self) -> None:
        """Its own transaction, so the count stays although the login is refused."""
        with self.write_account() as repo:
            lock_until = self.now() + timedelta(minutes=LOCK_MINUTES)
            repo.login_failed(self.principal.user_id, lock_until.strftime(SECONDS))

    def logout(self) -> None:
        with self.write_account() as repo:
            repo.revoke_token(self.principal.token_id)

    def me(self) -> dict:
        with self.read() as repo:
            row = repo.profile(self.principal.user_id)
        return row | {
            "clinic": {"public_id": row["public_id"], "name": row["clinic"]},
            "subscription": {"tier": row["tier"], "paid_until": row["paid_until"],
                             "status": security.subscription_status(row["paid_until"], row["grace_days"])}}

    def _confirm(self, password: str, field: str) -> dict:
        with self.read() as repo:
            row = repo.profile(self.principal.user_id)
        if not security.password_matches(row["password_hash"], password):
            raise invalid(field, "That is not your current password.")
        return row

    def change_password(self, current: str, new: str) -> None:
        self._confirm(current, "current_password")
        if new == current:
            raise invalid("new_password", "Choose a password you are not using now.")
        password_hash = security.hash_password(new)
        with self.write_account() as repo:
            repo.set_password(self.principal.user_id, password_hash)
            repo.revoke_others(self.principal.staff_id, keep=self.principal.token_id)

    def start_two_step(self) -> dict:
        secret = security.new_two_step_secret()
        with self.write_account() as repo:
            row = repo.profile(self.principal.user_id)
            if row["two_step_enabled"]:
                raise AppError("already_exists", "2-step login is already on.")
            repo.set_two_step(self.principal.user_id, secret, False)
        return {"secret": secret, "otpauth_url": security.two_step_url(row["username"], secret)}

    def enable_two_step(self, code: str) -> None:
        with self.write_account() as repo:
            row = repo.profile(self.principal.user_id)
            if row["two_step_enabled"]:
                raise AppError("already_exists", "2-step login is already on.")
            if row["two_step_secret"] is None:
                raise invalid("code", "Start the 2-step setup first.")
            step = security.matching_step(row["two_step_secret"], code)
            if step is None:
                raise AppError("bad_code")
            repo.set_two_step(self.principal.user_id, row["two_step_secret"], True)
            repo.use_code(self.principal.user_id, step)

    def disable_two_step(self, password: str) -> None:
        self._confirm(password, "password")
        with self.write_account() as repo:
            repo.set_two_step(self.principal.user_id, None, False)
