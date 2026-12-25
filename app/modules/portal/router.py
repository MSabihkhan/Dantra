from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, Response

from app.core.security import (PORTAL_COOKIE, Connection, allow, allow_patient, current_patient, limit_portal_opens,
                               provide)
from app.core.types import Day, Id
from app.modules.portal import schemas as s
from app.modules.portal.service import SESSION_MINUTES, PortalAccessService, PortalService

router = APIRouter(tags=["portal"])
STAFF = provide(PortalAccessService)
PATIENT = provide(PortalService, who=current_patient)


# ----- For staff -----
@router.get("/settings/portal", response_model=s.PortalSettingsOut, dependencies=allow("clinic.read"))
def settings(service: PortalAccessService = STAFF):
    return service.settings_of_clinic()


@router.put("/settings/portal", response_model=s.PortalSettingsOut, dependencies=allow("clinic.manage"))
def save_settings(data: s.PortalSettings, service: PortalAccessService = STAFF):
    return service.save_settings(data.model_dump())


@router.post("/patients/{patient_id}/portal-link", response_model=s.LinkOut, dependencies=allow("patients"))
def link(patient_id: Id, data: s.LinkIn, request: Request, service: PortalAccessService = STAFF):
    return service.link(patient_id, data.replace, request.app.state.settings.site_url or str(request.base_url))


# ----- For the patient -----
@router.post("/portal/session", response_model=s.PortalHome, dependencies=[Depends(limit_portal_opens)])
def open_link(data: s.OpenIn, request: Request, response: Response, con: Connection):
    settings = request.app.state.settings
    session, home = PortalService.open(con, settings, data.token)
    response.set_cookie(PORTAL_COOKIE, session, max_age=SESSION_MINUTES * 60, path="/api/v1/portal", httponly=True,
                        samesite="strict", secure=settings.secure_cookie)
    return home


@router.get("/portal/me", response_model=s.PortalHome, dependencies=allow_patient())
def home(service: PortalService = PATIENT):
    return service.home()


@router.get("/portal/visits/{visit_id}/slots", response_model=list[s.SlotOut], dependencies=allow_patient())
def slots(visit_id: Id, day: Annotated[Day, Query(alias="from")], days: Annotated[int, Query(ge=0, le=14)],
          service: PortalService = PATIENT):
    return service.slots(visit_id, day, days)


@router.post("/portal/visits/{visit_id}/move", response_model=s.PortalHome, dependencies=allow_patient())
def move(visit_id: Id, data: s.MoveIn, service: PortalService = PATIENT):
    return service.move(visit_id, data.starts_at, data.message)


@router.post("/portal/visits/{visit_id}/cancel", response_model=s.PortalHome, dependencies=allow_patient())
def cancel(visit_id: Id, data: s.CancelIn, service: PortalService = PATIENT):
    return service.cancel(visit_id, data.message)


@router.delete("/portal/requests/{request_id}", response_model=s.PortalHome, dependencies=allow_patient())
def withdraw(request_id: Id, service: PortalService = PATIENT):
    return service.withdraw(request_id)
