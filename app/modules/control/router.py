from fastapi import APIRouter, Depends, Request, Response

from app.core.security import (CONTROL_COOKIE, SESSION_HOURS, Connection, allow_admin, current_admin, limit_tries,
                               provide)
from app.core.types import Id
from app.modules.control.schemas import AdminLoginIn, AdminMe, ClinicRow, NewOwnerPassword, PlanIn, SignupSwitch
from app.modules.control.service import ControlService

router = APIRouter(prefix="/control", tags=["control"])
SERVICE = provide(ControlService, current_admin)
PATH = "/api/v1/control"  # the browser sends the cookie nowhere else


@router.post("/login", response_model=AdminMe, dependencies=[Depends(limit_tries)])
def login(data: AdminLoginIn, request: Request, response: Response, con: Connection):
    token, me = ControlService.login(con, data.username, data.password)
    response.set_cookie(CONTROL_COOKIE, token, max_age=SESSION_HOURS * 3600, path=PATH, httponly=True, samesite="strict",
                        secure=request.app.state.settings.secure_cookie)
    return me


@router.post("/logout", status_code=204, dependencies=allow_admin())
def logout(request: Request, response: Response, service: ControlService = SERVICE):
    service.logout()
    response.delete_cookie(CONTROL_COOKIE, path=PATH, httponly=True, samesite="strict",
                           secure=request.app.state.settings.secure_cookie)


@router.get("/clinics", response_model=list[ClinicRow], dependencies=allow_admin())
def clinics(service: ControlService = SERVICE):
    return service.clinics()


@router.put("/clinics/{clinic_id}/plan", response_model=ClinicRow, dependencies=allow_admin())
def set_plan(clinic_id: Id, data: PlanIn, service: ControlService = SERVICE):
    return service.set_plan(clinic_id, data.model_dump())


@router.post("/clinics/{clinic_id}/reset-owner", response_model=NewOwnerPassword, dependencies=allow_admin())
def reset_owner(clinic_id: Id, service: ControlService = SERVICE):
    return service.reset_owner(clinic_id)


@router.get("/signup", response_model=SignupSwitch, dependencies=allow_admin())
def signup(service: ControlService = SERVICE):
    return service.signup()


@router.put("/signup", response_model=SignupSwitch, dependencies=allow_admin())
def set_signup(data: SignupSwitch, service: ControlService = SERVICE):
    return service.set_signup(data.open)
