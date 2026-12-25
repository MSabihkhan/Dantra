from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from app.core.types import Day, Password, Request, Stamp


class AdminLoginIn(Request):
    username: Annotated[str, StringConstraints(max_length=40, to_lower=True)]
    password: Password


class AdminMe(BaseModel):
    username: str


class ClinicRow(BaseModel):
    id: int
    name: str
    created_at: Stamp
    tier: str
    paid_until: str | None
    grace_days: int
    status: Literal["active", "grace", "read_only"]
    owner: str | None
    username: str | None
    phone: str | None
    email: str | None
    last_login: Stamp | None


class PlanIn(Request):
    tier: Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_-]{1,19}$")]
    paid_until: Day | None
    grace_days: Annotated[int, Field(ge=0, le=60)]


class SignupSwitch(Request):
    open: bool


class NewOwnerPassword(BaseModel):
    username: str
    temporary_password: str
