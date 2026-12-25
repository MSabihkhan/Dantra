from typing import Literal

from pydantic import BaseModel, model_validator

from app.core.types import Id, Line, Money, Request, Tooth


class JobIn(Request):
    patient_id: Id
    procedure_id: Id
    tooth: Tooth | None = None
    dentist_id: Id | None = None
    discount: Money = 0
    checkup_session_id: Id | None = None
    checkup_skip_reason: Line | None = None

    @model_validator(mode="after")
    def checkup_or_reason(self):
        if (self.checkup_session_id is None) == (self.checkup_skip_reason is None):
            raise ValueError("Choose the checkup this comes from, or write why there was none.")
        return self


class DiscountIn(Request):
    discount: Money


class JobOut(BaseModel):
    id: int
    procedure: str
    tooth: str | None
    dentist_id: int | None = None
    dentist: str | None
    status: Literal["open", "done", "cancelled"]
    planned_sessions: int
    sessions_done: int
    agreed_price: int
    discount: int
    balance: int
    minutes: int


class CheckupToAssign(BaseModel):
    id: int
    patient_id: int
    full_name: str
    complaint: str
    notes: str | None
    dentist: str
    starts_at: str
