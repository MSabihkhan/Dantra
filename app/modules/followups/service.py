from app.core.base import BaseService
from app.core.errors import AppError
from app.modules.followups.repository import FollowupRepository


class FollowupService(BaseService[FollowupRepository]):
    repository = FollowupRepository

    def due(self, day: str | None) -> list[dict]:
        with self.read() as repo:
            return repo.due(day or self.today())

    def add(self, patient_id: int, job_id: int | None, due_on: str, reason: str) -> dict:
        with self.write() as repo:
            repo.patient(patient_id)
            return {"id": repo.add(patient_id, job_id, due_on, reason)}  # the job must be this patient's, or 404

    def queue_dues(self) -> dict:
        with self.write() as repo:
            return {"created": repo.queue_dues(self.today())}

    def close(self, followup_id: int, status: str, outcome: str | None) -> None:
        with self.write() as repo:
            if repo.followup(followup_id)["status"] != "pending":
                raise AppError("bad_status", "This follow-up is already closed.")
            repo.close(followup_id, self.principal.staff_id, status, outcome)
