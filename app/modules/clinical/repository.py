from app.core.base import BaseRepository


class ClinicalRepository(BaseRepository):
    def procedure(self, procedure_id: int) -> dict:
        return self.must("get_procedure", procedure=procedure_id)

    def visit(self, visit_id: int) -> dict:
        return self.must("get_visit", session=visit_id)

    def patient_jobs(self, patient_id: int) -> list[dict]:
        return self.all("job_progress", patient=patient_id)

    def add_job(self, **data) -> int:
        return self.one("create_job", **data)["id"]

    def set_discount(self, job_id: int, discount: int) -> None:
        self.must("set_discount", job=job_id, discount=discount)

    def complete(self, job_id: int) -> bool:
        return self.one("complete_job", job=job_id) is not None

    def cancel(self, job_id: int) -> bool:
        return self.one("cancel_job", job=job_id) is not None

    def checkups_to_assign(self, day: str) -> list[dict]:
        return self.all("checkups_to_assign", day=day)
