from typing import Annotated

from fastapi import APIRouter, Query

from app.core.security import allow, provide
from app.core.types import Day, Id
from app.modules.scheduling import schemas as s
from app.modules.scheduling.service import SchedulingService

router = APIRouter(tags=["schedule"])
SERVICE = provide(SchedulingService)


@router.get("/schedule/day", response_model=list[s.VisitOut], dependencies=allow("schedule"))
def day(branch_id: Id, day: Day, service: SchedulingService = SERVICE):
    return service.day(branch_id, day)


@router.get("/schedule/free-slots", response_model=list[s.SlotOut], dependencies=allow("schedule"))
def free_slots(branch_id: Id, dentist_id: Id, day: Day, minutes: Annotated[int, Query(ge=5, le=720)],
               days: Annotated[int, Query(ge=0, le=30)] = 0, limit: Annotated[int, Query(ge=1, le=100)] = 100,
               service: SchedulingService = SERVICE):
    return service.free_slots(branch_id, dentist_id, day, days, minutes, limit)


@router.post("/schedule/check", response_model=list[s.ConflictOut], dependencies=allow("schedule"))
def check(data: s.CheckIn, service: SchedulingService = SERVICE):
    return service.check(**data.model_dump())


@router.post("/visits", response_model=s.VisitOut, status_code=201, dependencies=allow("schedule"))
def book(data: s.VisitIn, service: SchedulingService = SERVICE):
    return service.book(**data.model_dump())


@router.get("/change-requests", response_model=list[s.ChangeRequestOut], dependencies=allow("schedule"))
def change_requests(service: SchedulingService = SERVICE):
    return service.change_requests()


@router.post("/change-requests/{request_id}/accept", response_model=s.VisitOut, dependencies=allow("schedule"))
def accept_request(request_id: Id, data: s.AcceptIn, service: SchedulingService = SERVICE):
    return service.accept_request(request_id, **data.model_dump())


@router.post("/change-requests/{request_id}/decline", status_code=204, dependencies=allow("schedule"))
def decline_request(request_id: Id, data: s.DeclineIn, service: SchedulingService = SERVICE):
    service.decline_request(request_id, data.reply)


@router.get("/visits/unmarked", response_model=list[s.CallOut], dependencies=allow("schedule"))
def unmarked(service: SchedulingService = SERVICE):
    return service.unmarked()


@router.get("/visits/reminders", response_model=list[s.CallOut], dependencies=allow("schedule"))
def reminders(day: Day, service: SchedulingService = SERVICE):
    return service.reminders(day)


@router.get("/visits/{visit_id}", response_model=s.VisitOut, dependencies=allow("schedule"))
def visit(visit_id: Id, service: SchedulingService = SERVICE):
    return service.visit(visit_id)


@router.patch("/visits/{visit_id}/time", response_model=s.VisitOut, dependencies=allow("schedule"))
def move(visit_id: Id, data: s.MoveIn, service: SchedulingService = SERVICE):
    return service.move(visit_id, **data.model_dump())


@router.patch("/visits/{visit_id}/status", response_model=s.VisitOut, dependencies=allow("schedule"))
def set_status(visit_id: Id, data: s.StatusIn, service: SchedulingService = SERVICE):
    return service.set_status(visit_id, data.status)


@router.post("/visits/{visit_id}/cancel", response_model=s.VisitOut, dependencies=allow("schedule"))
def cancel(visit_id: Id, data: s.CancelIn, service: SchedulingService = SERVICE):
    return service.cancel(visit_id, data.reason)


@router.put("/visits/{visit_id}/notes", response_model=s.VisitOut, dependencies=allow("visit_notes"))
def save_notes(visit_id: Id, data: s.NotesIn, service: SchedulingService = SERVICE):
    return service.save_notes(visit_id, data.notes)


@router.put("/visits/{visit_id}/jobs/{job_id}", response_model=s.VisitOut, dependencies=allow("schedule"))
def add_job(visit_id: Id, job_id: Id, service: SchedulingService = SERVICE):
    return service.add_job(visit_id, job_id)


@router.delete("/visits/{visit_id}/jobs/{job_id}", response_model=s.VisitOut, dependencies=allow("schedule"))
def remove_job(visit_id: Id, job_id: Id, service: SchedulingService = SERVICE):
    return service.remove_job(visit_id, job_id)
