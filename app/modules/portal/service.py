import secrets
import sqlite3
from datetime import date, datetime, timedelta

from app.core import config, security
from app.core.base import BaseService
from app.core.config import Settings
from app.core.errors import AppError
from app.core.permissions import Principal
from app.core.unit_of_work import UnitOfWork
from app.modules.portal.links import LINK_DAYS, make_token, read_token
from app.modules.portal.repository import PortalRepository
from app.modules.scheduling.service import MINUTE, patient_cancel_reason, same_length

SESSION_MINUTES = 60
MAX_DAYS_AHEAD = 60


class PortalAccessService(BaseService[PortalRepository]):
    """The staff side: settings and links."""
    repository = PortalRepository

    def settings_of_clinic(self) -> dict:
        with self.read() as repo:
            return repo.settings()

    def save_settings(self, settings: dict) -> dict:
        with self.write() as repo:
            repo.save_settings(settings)
            return repo.settings()

    def link(self, patient_id: int, replace: bool, site_url: str) -> dict:
        with (self.write if replace else self.read)() as repo:
            repo.patient(patient_id)
            if not self.settings.portal_secret or not repo.settings()["portal_enabled"]:
                raise AppError("change_not_allowed", "The patient portal is switched off.")
            version = repo.replace_link(patient_id) if replace else repo.link_version(patient_id)
        expires = self.now() + timedelta(days=LINK_DAYS)
        token = make_token(self.settings.portal_secret, patient_id, version, int(expires.timestamp()))
        return {"url": f"{site_url.rstrip('/')}/my#{token}", "expires_on": expires.strftime("%Y-%m-%d")}


def why_not(visit: dict, mode: str, cutoff_hours: int, now: datetime) -> str | None:
    """The one rule for online changes: the error code, or None if the patient may go ahead."""
    if mode == "off" or visit["status"] not in ("booked", "confirmed"):
        return "change_not_allowed"
    return "too_late_to_change" if now > change_deadline(visit["starts_at"], cutoff_hours) else None


def change_deadline(starts_at: str, cutoff_hours: int) -> datetime:
    return datetime.strptime(starts_at, MINUTE) - timedelta(hours=cutoff_hours)


class PortalService(BaseService[PortalRepository]):
    """The patient side. patient_id only ever comes from the portal session."""
    repository = PortalRepository
    read_only_message = "Online changes are not available at the moment. Please call the clinic."

    @classmethod
    def open(cls, con: sqlite3.Connection, settings: Settings, token: str) -> tuple[str, dict]:
        """Swaps a link for a short session: (session token, PortalHome)."""
        now = config.now()
        link = settings.portal_secret and read_token(settings.portal_secret, token, now.timestamp())
        if not link:
            raise AppError("link_expired")
        patient_id, version = link
        with UnitOfWork(con, None) as uow:
            owner = PortalRepository(uow).link_owner(patient_id, version)
        if owner is None:
            raise AppError("link_expired")
        session = secrets.token_urlsafe(32)
        service = cls(con, Principal(staff_id=None, clinic_id=owner["clinic_id"], role="patient",
                                     patient_id=patient_id), settings)
        with service.write_account() as repo:
            expires = now + timedelta(minutes=SESSION_MINUTES)
            repo.add_session(patient_id, version, security.hash_token(session), expires.strftime("%Y-%m-%d %H:%M:%S"))
        service.principal = security.portal_principal(con, session)  # knows whether the plan has ended
        return session, service.home()

    def _now(self) -> datetime:
        return self.now().replace(tzinfo=None)

    def home(self) -> dict:
        with self.read() as repo:
            return self._home(repo)

    def _home(self, repo: PortalRepository) -> dict:
        rules, now = repo.settings(), self._now()
        visits = [self._shown(visit, rules, now) for visit in repo.visits(self.principal.patient_id)]  # newest first
        upcoming = [v for v in visits
                    if v["status"] in ("booked", "confirmed", "arrived") and v["ends_at"] > now.strftime(MINUTE)]
        return {"patient": repo.patient(self.principal.patient_id)["full_name"].split()[0], "clinic": repo.clinic(),
                "settings": rules, "upcoming": upcoming[::-1], "past": [v for v in visits if v not in upcoming][:10]}

    def _shown(self, visit: dict, rules: dict, now: datetime) -> dict:
        cutoff, writable = rules["change_cutoff_hours"], not self.principal.read_only
        waiting = visit["request_id"] and visit["status"] in ("booked", "confirmed")
        return visit | {
            "can_move": writable and why_not(visit, rules["move_mode"], cutoff, now) is None,
            "can_cancel": writable and why_not(visit, rules["cancel_mode"], cutoff, now) is None,
            "change_deadline": change_deadline(visit["starts_at"], cutoff).strftime(MINUTE),
            "request": {"id": visit["request_id"], "kind": visit["request"], "wanted_start": visit["wanted_start"]}
            if waiting else None}

    def _changeable(self, repo: PortalRepository, visit_id: int, mode: str) -> tuple[dict, dict]:
        """(visit, rules) if this patient may change this visit now; mode is move_mode or cancel_mode."""
        visit = next((v for v in repo.visits(self.principal.patient_id) if v["id"] == visit_id), None)
        if visit is None:
            raise AppError("not_found")
        rules = repo.settings()
        refused = why_not(visit, rules[mode], rules["change_cutoff_hours"], self._now())
        if refused:
            raise AppError(refused)
        return visit, rules

    def _open_slots(self, repo: PortalRepository, visit: dict, rules: dict, first: date, last: date) -> list[dict]:
        """Times this visit could move to. Used to show them and again to accept one."""
        dentist = repo.staff(visit["dentist_id"])
        if not (dentist["active"] and dentist["takes_patients"]):
            return []
        earliest = self._now() + timedelta(hours=rules["change_cutoff_hours"], seconds=59)  # part of a minute rounds up
        last = min(last, self._now().date() + timedelta(days=MAX_DAYS_AHEAD))
        if last < first:
            return []
        starts, ends = (datetime.strptime(visit[k], MINUTE) for k in ("starts_at", "ends_at"))
        # One day earlier too: a night shift that began then can have times after midnight.
        found = repo.slots(visit, self.principal.patient_id, int((ends - starts).total_seconds()) // 60,
                           (first - timedelta(days=1)).isoformat(), (last - first).days + 1, earliest.strftime(MINUTE))
        return [s for s in found
                if first.isoformat() <= s["slot_start"][:10] <= last.isoformat() and s["slot_start"] != visit["starts_at"]]

    def slots(self, visit_id: int, day: str, days: int) -> list[dict]:
        first = date.fromisoformat(day)
        with self.read() as repo:
            visit, rules = self._changeable(repo, visit_id, "move_mode")
            found = self._open_slots(repo, visit, rules, first, first + timedelta(days=days))
        return [{"starts_at": s["slot_start"], "ends_at": s["slot_end"]} for s in found]

    def move(self, visit_id: int, starts_at: str, message: str | None) -> dict:
        with self.write() as repo:
            visit, rules = self._changeable(repo, visit_id, "move_mode")
            hours = rules["change_cutoff_hours"]
            if self._now() > change_deadline(starts_at, hours):
                raise AppError("too_late_to_change", f"Choose a time at least {hours} hours from now."
                               if hours else "Choose a time that has not passed.")
            day = date.fromisoformat(starts_at[:10])
            if rules["move_mode"] == "request":
                if day > self._now().date() + timedelta(days=MAX_DAYS_AHEAD):
                    raise AppError("slot_not_available")
                repo.add_request(visit_id, self.principal.patient_id, "move", starts_at, message)
            else:
                slot = next((s for s in self._open_slots(repo, visit, rules, day, day) if s["slot_start"] == starts_at),
                            None)
                if slot is None or not repo.move(visit, slot):
                    raise AppError("slot_not_available")
                repo.close_requests(visit_id, self.principal.patient_id)
            return self._home(repo)

    def cancel(self, visit_id: int, message: str | None) -> dict:
        with self.write() as repo:
            _, rules = self._changeable(repo, visit_id, "cancel_mode")
            if rules["cancel_mode"] == "request":
                repo.add_request(visit_id, self.principal.patient_id, "cancel", None, message)
            else:
                repo.cancel(visit_id, patient_cancel_reason(message))
                repo.close_requests(visit_id, self.principal.patient_id)
            return self._home(repo)

    def withdraw(self, request_id: int) -> dict:
        with self.write() as repo:
            repo.withdraw_request(request_id, self.principal.patient_id)
            return self._home(repo)
