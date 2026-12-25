"""Field types shared by the request and response models."""
import re
from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from app.core import config


class Request(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)


def _date_text(pattern: str, example: str):
    def check(value: str) -> str:
        try:
            when = datetime.strptime(value, pattern)
            ok = when.strftime(pattern) == value and 1900 <= when.year <= 2100  # a bare clock time is in 1900
        except ValueError:
            ok = False
        if not ok:
            raise ValueError(f"Use the form {example}.")
        return value
    return AfterValidator(check)


def _phone(value: str) -> str:
    digits = re.sub(r"[\s\-().]", "", value)
    if digits.startswith("00"):
        digits = "+" + digits[2:]
    elif digits.startswith("0"):
        digits = "+92" + digits[1:]
    elif re.fullmatch(r"3[0-9]{9}", digits):
        digits = "+92" + digits
    elif re.fullmatch(r"92[0-9]{9,10}", digits):
        digits = "+" + digits
    if not re.fullmatch(r"\+92[0-9]{9,10}|\+(?!92)[1-9][0-9]{7,14}", digits):
        raise ValueError("Enter a full phone number, for example 0300 1234567.")
    return digits


def _not_future(value: str) -> str:
    if value > config.now().strftime("%Y-%m-%d"):
        raise ValueError("This date is in the future.")
    return value


def _email(value: str) -> str:
    if not re.fullmatch(r"[^\s@,;:<>()\[\]\"\\\x00-\x1f\x7f]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+", value):
        raise ValueError("Enter an email address, for example name@example.com.")
    return value


Id = Annotated[int, Field(ge=1, le=2**53)]
Money = Annotated[int, Field(ge=0, le=100_000_000)]
Amount = Annotated[int, Field(ge=1, le=100_000_000)]
Name = Annotated[str, StringConstraints(min_length=1, max_length=120)]
Line = Annotated[str, StringConstraints(min_length=1, max_length=300)]   # a reason, a reference
Text = Annotated[str, StringConstraints(max_length=5000)]                # notes
Password = Annotated[str, StringConstraints(strip_whitespace=False, max_length=128)]
NewPassword = Annotated[str, StringConstraints(strip_whitespace=False, min_length=10, max_length=128)]
Phone = Annotated[str, AfterValidator(_phone)]
Email = Annotated[str, StringConstraints(max_length=254), AfterValidator(_email)]
Day = Annotated[str, _date_text("%Y-%m-%d", "2026-12-31")]
PastDay = Annotated[Day, AfterValidator(_not_future)]
Minute = Annotated[str, _date_text("%Y-%m-%d %H:%M", "2026-12-31 17:30")]
Clock = Annotated[str, _date_text("%H:%M", "17:30")]
Tooth = Annotated[str, StringConstraints(pattern=r"^([1-4][1-8]|[5-8][1-5])$")]
Role = Literal["owner", "dentist", "receptionist"]
Method = Literal["cash", "card", "bank_transfer", "mobile_wallet"]

Stamp = Annotated[str, AfterValidator(lambda value: value[:16])]  # the database keeps seconds, the API does not


class Created(BaseModel):
    id: int
