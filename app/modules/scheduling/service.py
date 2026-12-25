from contextlib import contextmanager
from datetime import datetime

from app.core.base import BaseService
from app.core.errors import AppError, invalid
from app.core.permissions import PermissionPolicy
from app.modules.scheduling.repository import SchedulingRepository

MINUTE = "%Y-%m-%d %H:%M"


def _check_order(starts_at: str, ends_at: str) -> None:
    if ends_at <= starts_at:
        raise invalid("ends_at", "The end must be after the start.")


def same_length(visit: dict, new_start: str) -> str:
    """When the visit ends if it starts at new_start instead."""
    start, end, new = (datetime.strptime(t, MINUTE) for t in (visit["starts_at"], visit["ends_at"], new_start))
    return (new + (end - start)).strftime(MINUTE)


def patient_cancel_reason(message: str | None) -> str:
    return f"Patient cancelled online: {message}" if message else "Patient cancelled online"


class SchedulingService(BaseService[SchedulingRepository]):
    repository = SchedulingRepository

    def _hide_notes(self, visit: dict) -> dict:
        return visit if PermissionPolicy.allows(self.principal, "visit_notes") else visit | {"notes": None}

    def day(self, branch_id: int, day: str) -> list[dict]:
        with self.read() as repo:
            repo.branch(branch_id)
            return [self._hide_notes(v) for v in repo.day(branch_id, day)]

    def visit(self, visit_id: int) -> dict:
        with self.read() as repo:
            return self._hide_notes(repo.visit(visit_id))

    def free_slots(self, branch_id: int, dentist_id: int, day: str, days: int, minutes: int, limit: int) -> list[dict]:
        with self.read() as repo:
            repo.branch(branch_id)
            repo.dentist(dentist_id)
            return repo.free_slots(branch_id, dentist_id, day, days, minutes, limit, self.minute())

    def check(self, branch_id: int, patient_id: int, dentist_id: int, chair_id: int, starts_at: str, ends_at: str,
              ignore_visit_id: int | None) -> list[dict]:
        """Warns before saving. Only looks, so it also works when the plan has ended."""
        _check_order(starts_at, ends_at)
        with self.read() as repo:
            repo.branch(branch_id)
            repo.patient(patient_id)
            repo.staff(dentist_id)
            repo.chair(chair_id)
            return repo.conflicts(branch_id, patient_id, dentist_id, chair_id, starts_at, ends_at, ignore_visit_id)

    # ----- Booking and moving -----
    @contextmanager
    def _count_refusals(self):
        """The refused booking has rolled back by now, so the count is saved on its own."""
        try:
            yield
        except AppError as refused:
            if refused.status_code == 409:
                with self.write() as repo:
                    repo.add_refusal(refused.code)
            raise

    @staticmethod
    def _check_chair(repo: SchedulingRepository, chair_id: int, branch_id: int) -> None:
        chair = repo.chair(chair_id)
        if chair["branch_id"] != branch_id:
            raise invalid("chair_id", "That chair is in another branch.")
        if not chair["active"]:
            raise invalid("chair_id", "That chair is not in use.")

    @staticmethod
    def _add_jobs(repo: SchedulingRepository, visit_id: int, patient_id: int, job_ids: list[int]) -> None:
        for job_id in job_ids:
            if repo.job(job_id)["patient_id"] != patient_id:
                raise invalid("job_ids", "That treatment belongs to another patient.")
        repo.add_jobs(visit_id, job_ids)

    def book(self, branch_id: int, patient_id: int, dentist_id: int, chair_id: int, kind: str, starts_at: str,
             ends_at: str, source: str, complaint: str | None, job_ids: list[int] | None,
             override_reason: str | None) -> dict:
        _check_order(starts_at, ends_at)
        job_ids = list(dict.fromkeys(job_ids or []))
        with self._count_refusals(), self.write() as repo:
            repo.branch(branch_id)
            repo.patient(patient_id)
            repo.dentist(dentist_id)
            self._check_chair(repo, chair_id, branch_id)
            # The insert runs first: a patient without open treatments gets checkup_needed, not "choose a treatment".
            visit_id = repo.insert_visit(self.principal.staff_id, branch_id, patient_id, dentist_id, chair_id, kind,
                                         complaint, starts_at, ends_at, source, override_reason)
            if kind == "treatment" and not job_ids:
                raise invalid("job_ids", "Choose at least one treatment.")
            self._add_jobs(repo, visit_id, patient_id, job_ids)
            return self._hide_notes(repo.visit(visit_id))

    def _move(self, repo: SchedulingRepository, visit: dict, starts_at: str, ends_at: str, dentist_id: int,
              chair_id: int, override_reason: str | None) -> None:
        _check_order(starts_at, ends_at)
        repo.dentist(dentist_id)
        self._check_chair(repo, chair_id, visit["branch_id"])
        if not repo.move(visit["id"], starts_at, ends_at, dentist_id, chair_id, override_reason):
            raise AppError("bad_status", "Only a booked or confirmed visit can be moved.")

    def move(self, visit_id: int, starts_at: str, ends_at: str, dentist_id: int, chair_id: int,
             override_reason: str | None) -> dict:
        with self._count_refusals(), self.write() as repo:
            self._move(repo, repo.visit(visit_id), starts_at, ends_at, dentist_id, chair_id, override_reason)
            return self._hide_notes(repo.visit(visit_id))

    # ----- What patients asked for in the portal -----
    def change_requests(self) -> list[dict]:
        with self.read() as repo:
            return [r | {"visit": self._hide_notes(repo.visit(r["session_id"]))} for r in repo.waiting_requests()]

    @staticmethod
    def _waiting_request(repo: SchedulingRepository, request_id: int) -> dict:
        request = repo.request(request_id)
        if request["status"] != "pending":
            raise AppError("request_already_answered")
        return request

    def accept_request(self, request_id: int, starts_at: str | None, ends_at: str | None, chair_id: int | None,
                       reply: str | None) -> dict:
        """Changes the visit and answers the request, or does neither."""
        with self.write() as repo:
            request = self._waiting_request(repo, request_id)
            visit = repo.visit(request["session_id"])
            if request["kind"] == "cancel":
                self._cancel(repo, visit, patient_cancel_reason(request["message"]))
            else:
                start = starts_at or request["wanted_start"]
                if start is None:
                    raise invalid("starts_at", "The patient did not name a time. Choose one.")
                end = ends_at or same_length(visit, start)
                chair = chair_id or self._free_chair(repo, visit, start, end)
                self._move(repo, visit, start, end, visit["dentist_id"], chair, None)
            repo.answer_request(request_id, self.principal.staff_id, "accepted", reply)
            return self._hide_notes(repo.visit(visit["id"]))

    @staticmethod
    def _free_chair(repo: SchedulingRepository, visit: dict, start: str, end: str) -> int:
        """The visit's own chair if it is free then, else another free one in the branch."""
        for chair in [visit["chair_id"], *repo.branch_chairs(visit["branch_id"])]:
            problems = repo.conflicts(visit["branch_id"], visit["patient_id"], visit["dentist_id"], chair, start, end,
                                      visit["id"])
            if not any(p["problem"] in ("chair_busy", "time_off") for p in problems):
                return chair
        return visit["chair_id"]  # nothing is free: the move is refused with the reason

    def decline_request(self, request_id: int, reply: str | None) -> None:
        with self.write() as repo:
            self._waiting_request(repo, request_id)
            repo.answer_request(request_id, self.principal.staff_id, "declined", reply)

    # ----- During the day -----
    def set_status(self, visit_id: int, status: str) -> dict:
        with self.write() as repo:
            repo.visit(visit_id)
            repo.set_status(visit_id, status)
            return self._hide_notes(repo.visit(visit_id))

    @staticmethod
    def _cancel(repo: SchedulingRepository, visit: dict, reason: str) -> None:
        if visit["status"] == "cancelled":
            raise AppError("bad_status", "This visit is already cancelled.")
        repo.cancel(visit["id"], reason)

    def cancel(self, visit_id: int, reason: str) -> dict:
        with self.write() as repo:
            self._cancel(repo, repo.visit(visit_id), reason)
            return self._hide_notes(repo.visit(visit_id))

    def save_notes(self, visit_id: int, notes: str) -> dict:
        with self.write() as repo:
            repo.save_notes(visit_id, notes)
            return repo.visit(visit_id)

    def add_job(self, visit_id: int, job_id: int) -> dict:
        with self.write() as repo:
            visit = repo.visit(visit_id)
            if job_id not in [job["id"] for job in visit["jobs"]]:
                self._add_jobs(repo, visit_id, visit["patient_id"], [job_id])
            return self._hide_notes(repo.visit(visit_id))

    def remove_job(self, visit_id: int, job_id: int) -> dict:
        with self.write() as repo:
            repo.visit(visit_id)
            repo.remove_job(visit_id, job_id)
            visit = repo.visit(visit_id)
            if not visit["jobs"]:
                raise invalid("job_id", "A treatment visit needs at least one treatment. Cancel the visit instead.")
            return self._hide_notes(visit)

    def unmarked(self) -> list[dict]:
        with self.read() as repo:
            return repo.unmarked(self.minute())

    def reminders(self, day: str) -> list[dict]:
        with self.read() as repo:
            return repo.reminders(day)
