from typing import Annotated, Literal

from pydantic import BaseModel, StringConstraints

from app.core.types import NewPassword, Password, Request, Role

Code = Annotated[str, StringConstraints(pattern=r"^[0-9]{6}$")]


class LoginIn(Request):
    username: Annotated[str, StringConstraints(max_length=40, to_lower=True)]
    password: Password
    code: Code | None = None


class PasswordIn(Request):
    current_password: Password
    new_password: NewPassword


class CodeIn(Request):
    code: Code


class ConfirmIn(Request):
    password: Password


class TwoStepStart(BaseModel):
    secret: str
    otpauth_url: str


class ClinicOut(BaseModel):
    public_id: str
    name: str


class SubscriptionOut(BaseModel):
    tier: str
    status: Literal["active", "grace", "read_only"]
    paid_until: str | None


class Me(BaseModel):
    staff_id: int
    full_name: str
    username: str
    role: Role
    takes_patients: bool
    must_change_password: bool
    two_step_enabled: bool
    clinic: ClinicOut
    subscription: SubscriptionOut
