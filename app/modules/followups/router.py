from fastapi import APIRouter

from app.core.security import allow, provide
from app.core.types import Created, Day, Id
from app.modules.followups.schemas import CloseIn, FollowupIn, FollowupOut, QueuedOut
from app.modules.followups.service import FollowupService

router = APIRouter(prefix="/followups", tags=["followups"])
SERVICE = provide(FollowupService)


@router.get("/due", response_model=list[FollowupOut], dependencies=allow("followups"))
def due(day: Day | None = None, service: FollowupService = SERVICE):
    return service.due(day)


@router.post("", response_model=Created, status_code=201, dependencies=allow("followups"))
def add(data: FollowupIn, service: FollowupService = SERVICE):
    return service.add(**data.model_dump())


@router.post("/queue-dues", response_model=QueuedOut, dependencies=allow("followups.dues"))
def queue_dues(service: FollowupService = SERVICE):
    return service.queue_dues()


@router.post("/{followup_id}/close", status_code=204, dependencies=allow("followups"))
def close(followup_id: Id, data: CloseIn, service: FollowupService = SERVICE):
    service.close(followup_id, data.status, data.outcome)
