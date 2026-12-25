from app.core.base import BaseService
from app.core.errors import AppError, invalid
from app.core.permissions import PermissionPolicy
from app.modules.clinical.repository import ClinicalRepository


class ClinicalService(BaseService[ClinicalRepository]):
    repository = ClinicalRepository

    def patient_jobs(self, patient_id: int) -> list[dict]:
        with self.read() as repo:
            repo.patient(patient_id)
            return repo.patient_jobs(patient_id)

    def prescribe(self, patient_id: int, procedure_id: int, tooth: str | None, dentist_id: int | None, discount: int,
                  checkup_session_id: int | None, checkup_skip_reason: str | None) -> dict:
        if discount > 0:
            PermissionPolicy.require(self.principal, "jobs.discount")
        with self.write() as repo:
            repo.patient(patient_id)
            procedure = repo.procedure(procedure_id)
            if not procedure["active"]:
                raise invalid("procedure_id", "This procedure is no longer on the price list.")
            if discount > procedure["default_price"]:
                raise invalid("discount", "The discount is more than the price.")
            if dentist_id is not None:
                repo.dentist(dentist_id)
            if checkup_session_id is not None and repo.visit(checkup_session_id)["patient_id"] != patient_id:
                raise AppError("not_found")
            return repo.job(repo.add_job(
                patient=patient_id, procedure=procedure_id, tooth=tooth, dentist=dentist_id, discount=discount,
                checkup=checkup_session_id, skip_reason=checkup_skip_reason))

    def set_discount(self, job_id: int, discount: int) -> dict:
        with self.write() as repo:
            job = repo.job(job_id)
            if job["status"] == "cancelled":
                raise AppError("job_not_open")
            if discount > job["agreed_price"]:
                raise invalid("discount", "The discount is more than the price.")
            if job["agreed_price"] - discount < job["paid"]:
                raise AppError("overpaid", "The patient has already paid more than that. Refund first.")
            repo.set_discount(job_id, discount)
            return repo.job(job_id)

    def complete(self, job_id: int) -> dict:
        with self.write() as repo:
            repo.job(job_id)
            if not repo.complete(job_id):
                raise AppError("job_not_open")
            return repo.job(job_id)

    def cancel(self, job_id: int) -> dict:
        with self.write() as repo:
            repo.job(job_id)
            if not repo.cancel(job_id):
                raise AppError("job_not_open")
            return repo.job(job_id)

    def checkups_to_assign(self, day: str) -> list[dict]:
        with self.read() as repo:
            return repo.checkups_to_assign(day)
