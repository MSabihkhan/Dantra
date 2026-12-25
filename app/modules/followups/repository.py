from app.core.base import BaseRepository


class FollowupRepository(BaseRepository):
    def due(self, day: str) -> list[dict]:
        return self.all("due_followups", today=day)

    def add(self, patient_id: int, job_id: int | None, due_on: str, reason: str) -> int:
        return self.one("add_followup", patient=patient_id, job=job_id, due_on=due_on, reason=reason)["id"]

    def queue_dues(self, day: str) -> int:
        return len(self.all("create_dues_followups", due_on=day))

    def followup(self, followup_id: int) -> dict:
        return self.must("get_followup", followup=followup_id)

    def close(self, followup_id: int, staff_id: int, status: str, outcome: str | None) -> None:
        self.must("close_followup", followup=followup_id, staff=staff_id, status=status, outcome=outcome)
