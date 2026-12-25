from typing import Annotated

from pydantic import BaseModel, Field

from app.core.types import Money, Name, Request

Sessions = Annotated[int, Field(ge=1, le=100)]
Minutes = Annotated[int, Field(ge=5, le=720)]
FollowUpDays = Annotated[int, Field(ge=1, le=3650)]


class ProcedureIn(Request):
    name: Name
    default_price: Money
    default_sessions: Sessions
    default_minutes: Minutes
    follow_up_days: FollowUpDays | None = None
    active: bool = True


class ProcedurePatch(Request):  # a field that is left out keeps its value
    name: Name = None
    default_price: Money = None
    default_sessions: Sessions = None
    default_minutes: Minutes = None
    follow_up_days: FollowUpDays | None = None
    active: bool = None


class ProcedureOut(BaseModel):
    id: int
    name: str
    default_price: int
    default_sessions: int
    default_minutes: int
    follow_up_days: int | None
    active: bool
