from pydantic import BaseModel

from app.core.types import Stamp


class Refusal(BaseModel):
    code: str
    count: int


class PilotOut(BaseModel):
    visits: int
    completed: int
    no_shows: int
    cancelled: int
    overrides: int
    refusals: list[Refusal]


class AuditOut(BaseModel):
    at: Stamp
    action: str
    by: str | None
    actor: str
    old_row: dict | None
    new_row: dict | None
