from fastapi import APIRouter, Request, Response

from app.core.errors import AppError
from app.core.security import Connection
from app.modules.auth.router import start_session
from app.modules.auth.schemas import Me
from app.modules.auth.service import AuthService
from app.modules.clinic.service import ClinicService
from app.modules.control.service import signup_open
from app.modules.signup.schemas import SignupIn, SignupInfo

router = APIRouter(prefix="/signup", tags=["signup"])


@router.get("", response_model=SignupInfo)
def info(request: Request, con: Connection):
    settings = request.app.state.settings
    return {"open": signup_open(con, settings), "trial_days": settings.trial_days}


@router.post("", response_model=Me, status_code=201)
def sign_up(data: SignupIn, request: Request, response: Response, con: Connection):
    """A new clinic on a free trial. The owner is logged in at once."""
    settings = request.app.state.settings
    if not signup_open(con, settings):
        raise AppError("forbidden", "Sign-up is not open right now.")
    request.app.state.signup_limiter.check(request.client.host if request.client else "unknown")
    ClinicService.create_clinic(con, data.clinic_name, "Main branch", data.full_name, data.username, data.password,
                                phone=data.phone, email=data.email, trial_days=settings.trial_days)
    token, me = AuthService.login(con, settings, data.username, data.password, None)
    start_session(response, settings, token)
    return me
