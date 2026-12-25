from typing import Annotated

from fastapi import APIRouter, Query

from app.core.security import allow, provide
from app.core.types import Day, Id
from app.modules.clinical.schemas import CheckupToAssign, DiscountIn, JobIn, JobOut
from app.modules.clinical.service import ClinicalService

router = APIRouter(tags=["clinical"])
SERVICE = provide(ClinicalService)


@router.get("/patients/{patient_id}/jobs", response_model=list[JobOut], dependencies=allow("jobs"))
def patient_jobs(patient_id: Id, service: ClinicalService = SERVICE):
    return service.patient_jobs(patient_id)


@router.post("/jobs", response_model=JobOut, status_code=201, dependencies=allow("jobs"))
def prescribe(data: JobIn, service: ClinicalService = SERVICE):
    return service.prescribe(**data.model_dump())


@router.patch("/jobs/{job_id}/discount", response_model=JobOut, dependencies=allow("jobs.discount"))
def set_discount(job_id: Id, data: DiscountIn, service: ClinicalService = SERVICE):
    return service.set_discount(job_id, data.discount)


@router.post("/jobs/{job_id}/complete", response_model=JobOut, dependencies=allow("jobs.finish"))
def complete(job_id: Id, service: ClinicalService = SERVICE):
    return service.complete(job_id)


@router.post("/jobs/{job_id}/cancel", response_model=JobOut, dependencies=allow("jobs.finish"))
def cancel(job_id: Id, service: ClinicalService = SERVICE):
    return service.cancel(job_id)


@router.get("/checkups/to-assign", response_model=list[CheckupToAssign], dependencies=allow("jobs"))
def checkups_to_assign(day: Annotated[Day, Query(alias="from")], service: ClinicalService = SERVICE):
    return service.checkups_to_assign(day)
