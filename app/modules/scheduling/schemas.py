from typing import Annotated, Literal

from pydantic import BaseModel, Field, model_validator

from app.core.types import Id, Line, Minute, Request, Text

Kind = Literal["checkup", "treatment"]
Status = Literal["booked", "confirmed", "arrived", "completed", "no_show", "cancelled"]


class SlotOut(BaseModel):
    starts_at: str
    ends_at: str
    chair_id: int


class CheckIn(Request):
    branch_id: Id
    patient_id: Id
    dentist_id: Id
    chair_id: Id
    starts_at: Minute
    ends_at: Minute
    ignore_visit_id: Id | None = None


class ConflictOut(BaseModel):
    problem: Literal["dentist_busy", "chair_busy", "patient_busy", "time_off"]
    visit_id: int | None
    starts_at: str
    ends_at: str


class VisitIn(Request):
    branch_id: Id
    patient_id: Id
    dentist_id: Id
    chair_id: Id
    kind: Kind
    starts_at: Minute
    ends_at: Minute
    source: Literal["phone", "walk_in"]
    complaint: Line | None = None
    job_ids: Annotated[list[Id], Field(max_length=20)] | None = None
    override_reason: Line | None = None

    @model_validator(mode="after")
    def checkup_has_complaint(self):
        if self.kind == "checkup" and self.complaint is None:
            raise ValueError("Write the patient's complaint for a checkup.")
        return self


class MoveIn(Request):
    starts_at: Minute
    ends_at: Minute
    dentist_id: Id
    chair_id: Id
    override_reason: Line | None = None


class StatusIn(Request):
    status: Literal["confirmed", "arrived", "completed", "no_show"]


class CancelIn(Request):
    reason: Line


class NotesIn(Request):
    notes: Text


class VisitJob(BaseModel):
    id: int
    procedure: str
    tooth: str | None


class VisitOut(BaseModel):
    id: int
    branch_id: int
    patient_id: int
    patient: str
    phone: str
    medical_alerts: str | None
    dentist_id: int
    dentist: str
    chair_id: int
    chair: str
    kind: Kind
    complaint: str | None
    starts_at: str
    ends_at: str
    status: Status
    jobs: list[VisitJob]
    override_reason: str | None
    cancel_reason: str | None
    notes: str | None


class ChangeRequestOut(BaseModel):
    id: int
    kind: Literal["move", "cancel"]
    wanted_start: str | None
    message: str | None
    visit: VisitOut


class AcceptIn(Request):
    starts_at: Minute | None = None
    ends_at: Minute | None = None
    chair_id: Id | None = None
    reply: Line | None = None


class DeclineIn(Request):
    reply: Line | None = None


class CallOut(BaseModel):
    id: int
    starts_at: str
    full_name: str
    phone: str
