from typing import Literal

from pydantic import BaseModel

from app.core.types import Day, Id, Line, Request

Reason = Literal["follow_up", "recall", "dues"]


class FollowupIn(Request):
    patient_id: Id
    job_id: Id | None = None
    due_on: Day
    reason: Reason


class CloseIn(Request):
    status: Literal["done", "cancelled"]
    outcome: Line | None = None


class FollowupOut(BaseModel):
    id: int
    reason: Reason
    due_on: str
    patient_id: int
    full_name: str
    phone: str
    procedure: str | None


class QueuedOut(BaseModel):
    created: int
