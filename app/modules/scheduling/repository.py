import json

from app.core.base import BaseRepository


def _visit(row: dict) -> dict:
    return row | {"jobs": json.loads(row["jobs"])}


class SchedulingRepository(BaseRepository):
    def chair(self, chair_id: int) -> dict:
        return self.must("get_chair", chair=chair_id)

    def day(self, branch_id: int, day: str) -> list[dict]:
        return [_visit(row) for row in self.all("day_calendar", branch=branch_id, day=day)]

    def visit(self, visit_id: int) -> dict:
        return _visit(self.must("get_visit", session=visit_id))

    def free_slots(self, branch_id: int, dentist_id: int, day: str, days: int, minutes: int, limit: int,
                   now: str) -> list[dict]:
        rows = self.all("free_slots", branch=branch_id, dentist=dentist_id, day=day, days=days, minutes=minutes,
                        limit=limit, now=now, step=15, patient=None, ignore_session=None)
        return [{"starts_at": r["slot_start"], "ends_at": r["slot_end"], "chair_id": r["chair_id"]} for r in rows]

    def conflicts(self, branch_id: int, patient_id: int, dentist_id: int, chair_id: int, starts_at: str, ends_at: str,
                  ignore_visit_id: int | None) -> list[dict]:
        rows = self.all("find_conflicts", branch=branch_id, patient=patient_id, dentist=dentist_id, chair=chair_id,
                        start=starts_at, end=ends_at, ignore_session=ignore_visit_id)
        return [r | {"visit_id": r["session_id"]} for r in rows]

    def insert_visit(self, staff_id: int, branch_id: int, patient_id: int, dentist_id: int, chair_id: int, kind: str,
                     complaint: str | None, starts_at: str, ends_at: str, source: str,
                     override_reason: str | None) -> int:
        return self.one("book_session", staff=staff_id, branch=branch_id, patient=patient_id, dentist=dentist_id,
                        chair=chair_id, kind=kind, complaint=complaint, start=starts_at, end=ends_at, source=source,
                        override_reason=override_reason)["id"]

    def add_jobs(self, visit_id: int, job_ids: list[int]) -> None:
        self.all("add_visit_jobs", session=visit_id, jobs=json.dumps(job_ids))

    def remove_job(self, visit_id: int, job_id: int) -> None:
        self.must("remove_visit_job", session=visit_id, job=job_id)

    def move(self, visit_id: int, starts_at: str, ends_at: str, dentist_id: int, chair_id: int,
             override_reason: str | None) -> bool:
        return self.one("reschedule_session", session=visit_id, start=starts_at, end=ends_at, dentist=dentist_id,
                        chair=chair_id, override_reason=override_reason) is not None

    def set_status(self, visit_id: int, status: str) -> None:
        self.must("set_session_status", session=visit_id, status=status)

    def cancel(self, visit_id: int, reason: str) -> None:
        self.must("cancel_session", session=visit_id, reason=reason)

    def save_notes(self, visit_id: int, notes: str) -> None:
        self.must("save_visit_notes", session=visit_id, notes=notes)

    def request(self, request_id: int) -> dict:
        return self.must("get_request", request=request_id)

    def waiting_requests(self) -> list[dict]:
        return self.all("open_requests")

    def answer_request(self, request_id: int, staff_id: int, status: str, reply: str | None) -> None:
        self.must("answer_request", request=request_id, staff=staff_id, status=status, reply=reply)

    def branch_chairs(self, branch_id: int) -> list[int]:
        return [chair["id"] for chair in self.all("list_chairs", branch=branch_id) if chair["active"]]

    def unmarked(self, now: str) -> list[dict]:
        return self.all("unmarked_visits", now=now)

    def reminders(self, day: str) -> list[dict]:
        return self.all("reminder_list", day=day)

    def add_refusal(self, code: str) -> None:
        self.one("add_refusal", code=code)
