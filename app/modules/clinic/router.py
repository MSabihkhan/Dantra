from typing import Annotated

from fastapi import APIRouter, Query

from app.core.security import allow, provide
from app.core.types import Day, Id
from app.modules.clinic import schemas as s
from app.modules.clinic.service import ClinicService

router = APIRouter(tags=["clinic"])
SERVICE = provide(ClinicService)


@router.get("/branches", response_model=list[s.BranchOut], dependencies=allow("clinic.read"))
def branches(service: ClinicService = SERVICE):
    return service.branches()


@router.post("/branches", response_model=s.BranchOut, status_code=201, dependencies=allow("clinic.manage"))
def add_branch(data: s.BranchIn, service: ClinicService = SERVICE):
    return service.add_branch(**data.model_dump())


@router.patch("/branches/{branch_id}", response_model=s.BranchOut, dependencies=allow("clinic.manage"))
def update_branch(branch_id: Id, data: s.BranchPatch, service: ClinicService = SERVICE):
    return service.update_branch(branch_id, data.model_dump(exclude_unset=True))


@router.get("/chairs", response_model=list[s.ChairOut], dependencies=allow("clinic.read"))
def chairs(branch_id: Id | None = None, service: ClinicService = SERVICE):
    return service.chairs(branch_id)


@router.post("/chairs", response_model=s.ChairOut, status_code=201, dependencies=allow("clinic.manage"))
def add_chair(data: s.ChairIn, service: ClinicService = SERVICE):
    return service.add_chair(**data.model_dump())


@router.patch("/chairs/{chair_id}", response_model=s.ChairOut, dependencies=allow("clinic.manage"))
def update_chair(chair_id: Id, data: s.ChairPatch, service: ClinicService = SERVICE):
    return service.update_chair(chair_id, data.model_dump(exclude_unset=True))


@router.get("/staff", response_model=list[s.StaffOut], dependencies=allow("clinic.read"))
def staff(service: ClinicService = SERVICE):
    return service.staff()


@router.post("/staff", response_model=s.StaffOut, status_code=201, dependencies=allow("clinic.manage"))
def add_staff(data: s.StaffIn, service: ClinicService = SERVICE):
    return service.add_staff(**data.model_dump())


@router.patch("/staff/{staff_id}", response_model=s.StaffOut, dependencies=allow("clinic.manage"))
def update_staff(staff_id: Id, data: s.StaffPatch, service: ClinicService = SERVICE):
    return service.update_staff(staff_id, data.model_dump(exclude_unset=True))


@router.post("/staff/{staff_id}/reset-password", status_code=204, dependencies=allow("clinic.manage"))
def reset_password(staff_id: Id, data: s.ResetIn, service: ClinicService = SERVICE):
    service.reset_password(staff_id, data.temporary_password)


@router.get("/working-hours", response_model=list[s.HoursOut], dependencies=allow("clinic.read"))
def hours(dentist_id: Id | None = None, service: ClinicService = SERVICE):
    return service.hours(dentist_id)


@router.put("/working-hours/{dentist_id}", response_model=list[s.HoursOut], dependencies=allow("clinic.manage"))
def replace_hours(dentist_id: Id, data: s.HoursIn, service: ClinicService = SERVICE):
    return service.replace_hours(dentist_id, **data.model_dump())


@router.get("/time-off", response_model=list[s.TimeOffOut], dependencies=allow("clinic.read"))
def time_off(day: Annotated[Day, Query(alias="from")], service: ClinicService = SERVICE):
    return service.time_off(day)


@router.post("/time-off", response_model=s.TimeOffCreated, status_code=201, dependencies=allow("clinic.manage"))
def add_time_off(data: s.TimeOffIn, service: ClinicService = SERVICE):
    return service.add_time_off(**data.model_dump())


@router.delete("/time-off/{time_off_id}", status_code=204, dependencies=allow("clinic.manage"))
def delete_time_off(time_off_id: Id, service: ClinicService = SERVICE):
    service.delete_time_off(time_off_id)
