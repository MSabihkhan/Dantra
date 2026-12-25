from fastapi import APIRouter, Depends, Request, Response

from app.core.config import Settings
from app.core.security import COOKIE, SESSION_HOURS, Connection, allow, limit_tries, provide
from app.modules.auth.schemas import CodeIn, ConfirmIn, LoginIn, Me, PasswordIn, TwoStepStart
from app.modules.auth.service import AuthService

router = APIRouter(prefix="/auth", tags=["auth"])
SERVICE = provide(AuthService)


def start_session(response: Response, settings: Settings, token: str) -> None:
    response.set_cookie(COOKIE, token, max_age=SESSION_HOURS * 3600, httponly=True, samesite="strict",
                        secure=settings.secure_cookie)


@router.post("/login", response_model=Me, dependencies=[Depends(limit_tries)])
def login(data: LoginIn, request: Request, response: Response, con: Connection):
    settings = request.app.state.settings
    token, me = AuthService.login(con, settings, data.username, data.password, data.code)
    start_session(response, settings, token)
    return me


@router.post("/logout", status_code=204, dependencies=allow("account"))
def logout(request: Request, response: Response, service: AuthService = SERVICE):
    service.logout()
    response.delete_cookie(COOKIE, httponly=True, samesite="strict", secure=request.app.state.settings.secure_cookie)


@router.get("/me", response_model=Me, dependencies=allow("account"))
def me(service: AuthService = SERVICE):
    return service.me()


@router.post("/password", status_code=204, dependencies=[*allow("account"), Depends(limit_tries)])
def change_password(data: PasswordIn, service: AuthService = SERVICE):
    service.change_password(data.current_password, data.new_password)


@router.post("/two-step/start", response_model=TwoStepStart, dependencies=allow("two_step"))
def start_two_step(service: AuthService = SERVICE):
    return service.start_two_step()


@router.post("/two-step/enable", status_code=204, dependencies=[*allow("two_step"), Depends(limit_tries)])
def enable_two_step(data: CodeIn, service: AuthService = SERVICE):
    service.enable_two_step(data.code)


@router.post("/two-step/disable", status_code=204, dependencies=[*allow("two_step"), Depends(limit_tries)])
def disable_two_step(data: ConfirmIn, service: AuthService = SERVICE):
    service.disable_two_step(data.password)
