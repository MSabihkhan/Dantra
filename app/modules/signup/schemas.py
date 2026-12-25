from pydantic import BaseModel

from app.core.types import Email, Name, NewPassword, Phone, Request
from app.modules.clinic.schemas import Username


class SignupIn(Request):
    clinic_name: Name
    full_name: Name
    phone: Phone
    email: Email
    username: Username
    password: NewPassword


class SignupInfo(BaseModel):
    open: bool
    trial_days: int
