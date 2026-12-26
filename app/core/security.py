"""Passwords, session tokens, 2-step codes, and the guard every route carries."""
import base64
import hashlib
import hmac
import secrets
import sqlite3
import struct
import threading
import time
from collections import defaultdict, deque
from collections.abc import Iterator
from datetime import date, timedelta
from typing import Annotated
from urllib.parse import quote, urlencode

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, Request

from app.core import config
from app.core.errors import AppError
from app.core.permissions import PermissionPolicy, Principal
from app.core.unit_of_work import UnitOfWork

COOKIE = "dental_session"
PORTAL_COOKIE = "dental_portal"
CONTROL_COOKIE = "dental_control"
SESSION_HOURS = 12

# ----- Passwords -----
_hasher = PasswordHasher()
_NOBODY = _hasher.hash(secrets.token_urlsafe(16))
# One check takes 64 MB on purpose. Without a limit, 40 login tries at once would take 2.4 GB and stop a small server.
_hashing = threading.BoundedSemaphore(2)


def hash_password(password: str) -> str:
    with _hashing:
        return _hasher.hash(password)


def password_matches(password_hash: str | None, password: str) -> bool:
    """Does the same work for an unknown user (no hash), so timing does not reveal usernames."""
    try:
        with _hashing:
            return _hasher.verify(password_hash or _NOBODY, password) and password_hash is not None
    except (VerificationError, InvalidHashError):
        return False


# ----- Session tokens -----
def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


# ----- 2-step codes (RFC 6238: SHA-1, 6 digits, 30 seconds) -----
def new_two_step_secret() -> str:
    return base64.b32encode(secrets.token_bytes(20)).decode()


def two_step_code(secret: str, step: int) -> str:
    digest = hmac.digest(base64.b32decode(secret), struct.pack(">Q", step), "sha1")
    start = digest[-1] & 15
    return f"{(int.from_bytes(digest[start:start + 4]) & 0x7FFFFFFF) % 1_000_000:06}"


def matching_step(secret: str, code: str) -> int | None:
    """The time step the code belongs to, allowing one step of clock drift either way."""
    current = int(time.time()) // 30
    for step in (current, current - 1, current + 1):
        if hmac.compare_digest(two_step_code(secret, step).encode(), code.encode()):
            return step
    return None


def two_step_url(username: str, secret: str) -> str:
    return f"otpauth://totp/{quote('Dental:' + username)}?" + urlencode({"secret": secret, "issuer": "Dental"})


# ----- Rate limits -----
class RateLimiter:
    """Tries per IP address in the last minute (or `seconds`). In memory: one server process."""

    def __init__(self, tries: int, seconds: int = 60, message: str | None = None):
        self.tries, self.seconds, self.message = tries, seconds, message
        self._tries: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, ip: str) -> None:
        now = time.monotonic()
        with self._lock:
            for key in [k for k, tries in self._tries.items() if tries[-1] < now - self.seconds]:
                del self._tries[key]
            tries = self._tries[ip]
            while tries and tries[0] < now - self.seconds:
                tries.popleft()
            if len(tries) >= self.tries:
                raise AppError("slow_down", self.message)
            tries.append(now)


def limit_tries(request: Request) -> None:
    request.app.state.limiter.check(request.client.host if request.client else "unknown")


def limit_portal_opens(request: Request) -> None:
    request.app.state.portal_limiter.check(request.client.host if request.client else "unknown")


# ----- Who is asking -----
def subscription_status(paid_until: str | None, grace_days: int) -> str:
    if paid_until is None:
        return "active"
    today, end = config.now().date(), date.fromisoformat(paid_until)
    if today <= end:
        return "active"
    return "grace" if today <= end + timedelta(days=grace_days) else "read_only"


def connection(request: Request) -> Iterator[sqlite3.Connection]:
    con = request.app.state.database.connect()
    try:
        yield con
    finally:
        con.close()


Connection = Annotated[sqlite3.Connection, Depends(connection)]


def _session(con: sqlite3.Connection, query: str, token: str | None, missing: str) -> dict:
    if token:
        with UnitOfWork(con, None) as uow:
            rows = uow.run(query, token_hash=hash_token(token), now=config.now().strftime("%Y-%m-%d %H:%M:%S"))
        if rows:
            return rows[0]
    raise AppError(missing)


def current_principal(request: Request, con: Connection) -> Principal:
    user = _session(con, "session_user", request.cookies.get(COOKIE), "not_logged_in")
    return Principal(
        staff_id=user["staff_id"], clinic_id=user["clinic_id"], role=user["role"],
        user_id=user["user_id"], token_id=user["token_id"],
        must_change_password=bool(user["must_change_password"]),
        read_only=subscription_status(user["paid_until"], user["grace_days"]) == "read_only")


def current_patient(request: Request, con: Connection) -> Principal:
    """A patient is only ever known by the portal cookie, staff only by the staff cookie."""
    if not request.app.state.settings.portal_secret:
        raise AppError("link_expired")
    return portal_principal(con, request.cookies.get(PORTAL_COOKIE))


def portal_principal(con: sqlite3.Connection, session: str | None) -> Principal:
    user = _session(con, "portal_session_user", session, "link_expired")
    return Principal(
        staff_id=None, clinic_id=user["clinic_id"], role="patient", patient_id=user["patient_id"],
        read_only=subscription_status(user["paid_until"], user["grace_days"]) == "read_only")


def current_admin(request: Request, con: Connection) -> Principal:
    """One of us. Belongs to no clinic (0), so a clinic's data cannot be read with it."""
    admin = _session(con, "admin_session", request.cookies.get(CONTROL_COOKIE), "not_logged_in")
    return Principal(staff_id=None, clinic_id=0, role="admin", user_id=admin["admin_id"], token_id=admin["token_id"])


CurrentPrincipal = Annotated[Principal, Depends(current_principal)]
CurrentPatient = Annotated[Principal, Depends(current_patient)]
CurrentAdmin = Annotated[Principal, Depends(current_admin)]


class Guard:
    def __init__(self, permission: str):
        assert permission in PermissionPolicy.ROLES, permission
        self.permission = permission

    def __call__(self, principal: CurrentPrincipal) -> None:
        PermissionPolicy.require(principal, self.permission)


class PatientGuard(Guard):
    def __call__(self, principal: CurrentPatient) -> None:
        PermissionPolicy.require(principal, self.permission)


class AdminGuard(Guard):
    def __call__(self, principal: CurrentAdmin) -> None:
        PermissionPolicy.require(principal, self.permission)


def allow(permission: str) -> list:
    """Goes on every route: dependencies=allow("patients")"""
    return [Depends(Guard(permission))]


def allow_patient() -> list:
    return [Depends(PatientGuard("portal"))]


def allow_admin() -> list:
    return [Depends(AdminGuard("control"))]


def provide(service_class: type, who=current_principal):
    """Builds a service for the logged-in staff member, or for the patient with who=current_patient."""
    def make(request: Request, con: Connection, principal: Annotated[Principal, Depends(who)]):
        return service_class(con, principal, request.app.state.settings)
    return Depends(make)
