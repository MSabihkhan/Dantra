from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, model_validator

from app.core.types import Clock, Day, Email, Id, Line, Minute, Name, NewPassword, Phone, Request, Role

Username = Annotated[str, StringConstraints(to_lower=True, pattern=r"^[a-zA-Z0-9][a-zA-Z0-9._-]{2,39}$")]


# In the Patch models a field that is left out keeps its value; null is refused unless the field is optional.
class BranchIn(Request):
    name: Name
    address: Line | None = None
    phone: Line | None = None


class BranchPatch(BranchIn):
    name: Name = None


class BranchOut(BaseModel):
    id: int
    name: str
    address: str | None
    phone: str | None


class ChairIn(Request):
    branch_id: Id
    name: Name


class ChairPatch(Request):
    name: Name = None
    active: bool = None


class ChairOut(BaseModel):
    id: int
    branch_id: int
    name: str
    active: bool


class StaffIn(Request):
    full_name: Name
    phone: Phone | None = None
    email: Email | None = None
    role: Role
    takes_patients: bool
    username: Username
    temporary_password: NewPassword


class StaffPatch(Request):
    full_name: Name = None
    phone: Phone | None = None
    email: Email | None = None
    role: Role = None
    takes_patients: bool = None
    active: bool = None


class StaffOut(BaseModel):
    id: int
    full_name: str
    phone: str | None
    email: str | None
    role: Role
    takes_patients: bool
    active: bool
    username: str | None


class ResetIn(Request):
    temporary_password: NewPassword


class Shift(Request):
    weekday: Annotated[int, Field(ge=1, le=7)]
    start_time: Clock
    end_time: Clock  # before start_time = runs past midnight

    @model_validator(mode="after")
    def not_empty(self):
        if self.start_time == self.end_time:
            raise ValueError("Start and end time are the same.")
        return self


class HoursIn(Request):
    branch_id: Id
    valid_from: Day
    hours: Annotated[list[Shift], Field(max_length=50)]


class HoursOut(BaseModel):
    id: int
    dentist_id: int
    branch_id: int
    weekday: int
    start_time: str
    end_time: str
    valid_from: str
    valid_to: str | None


class TimeOffIn(Request):
    branch_id: Id | None = None
    dentist_id: Id | None = None
    chair_id: Id | None = None
    starts_at: Minute
    ends_at: Minute
    reason: Line


class TimeOffOut(BaseModel):
    id: int
    branch_id: int | None
    dentist_id: int | None
    dentist: str | None
    chair_id: int | None
    chair: str | None
    starts_at: str
    ends_at: str
    reason: str


class VisitToMove(BaseModel):
    id: int
    starts_at: str
    full_name: str
    phone: str
    dentist: str


class TimeOffCreated(BaseModel):
    id: int
    visits_to_move: list[VisitToMove]
