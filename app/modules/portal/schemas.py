from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from app.core.types import Line, Minute, Request

Mode = Literal["self", "request", "off"]
Status = Literal["booked", "confirmed", "arrived", "completed", "no_show", "cancelled"]


class PortalSettings(Request):
    portal_enabled: bool
    move_mode: Mode
    cancel_mode: Mode
    change_cutoff_hours: Annotated[int, Field(ge=0, le=168)]
    reminder_hours: Annotated[int, Field(ge=1, le=168)]


class PortalSettingsOut(BaseModel):
    portal_enabled: bool
    move_mode: Mode
    cancel_mode: Mode
    change_cutoff_hours: int
    reminder_hours: int


class LinkIn(Request):
    replace: bool = False


class LinkOut(BaseModel):
    url: str
    expires_on: str


class OpenIn(Request):
    token: Annotated[str, StringConstraints(max_length=200)]


class MoveIn(Request):
    starts_at: Minute
    message: Line | None = None


class CancelIn(Request):
    message: Line | None = None


class SlotOut(BaseModel):
    starts_at: str
    ends_at: str


# Everything a patient can see. Never phone, email, notes, complaint, medical alerts or money.
class BranchOut(BaseModel):
    name: str
    address: str | None
    phone: str | None


class ClinicOut(BaseModel):
    name: str
    branches: list[BranchOut]


class RulesOut(BaseModel):
    move_mode: Mode
    cancel_mode: Mode
    change_cutoff_hours: int


class RequestOut(BaseModel):
    id: int
    kind: Literal["move", "cancel"]
    wanted_start: str | None


class PortalVisit(BaseModel):
    id: int
    kind: Literal["checkup", "treatment"]
    starts_at: str
    ends_at: str
    status: Status
    dentist: str
    branch: str
    branch_phone: str | None
    treatments: list[str]
    can_move: bool
    can_cancel: bool
    change_deadline: str
    request: RequestOut | None


class PortalHome(BaseModel):
    patient: str
    clinic: ClinicOut
    settings: RulesOut
    upcoming: list[PortalVisit]
    past: list[PortalVisit]
