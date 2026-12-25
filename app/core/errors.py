"""Every error the API can answer with, and how database refusals map to them."""
import re
import sqlite3

from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

CODES = {
    "not_logged_in": (401, "Please log in."),
    "link_expired": (401, "This link no longer works. Please ask the clinic for a new one."),
    "bad_login": (401, "Wrong username or password."),
    "code_required": (401, "Enter the 6-digit code from your authenticator app."),
    "bad_code": (401, "That code is not right. Wait for a new one and try again."),
    "subscription_read_only": (402, "Your plan has ended. You can still see everything, but not make changes."),
    "forbidden": (403, "Your role is not allowed to do this."),
    "csrf": (403, "This request did not come from the app. Refresh the page and try again."),
    "password_change_required": (403, "Choose a new password first."),
    "not_found": (404, "We could not find that."),
    "chair_clash": (409, "That chair is already booked then."),
    "patient_clash": (409, "This patient already has a visit at that time."),
    "dentist_clash": (409, "The dentist is already busy then."),
    "outside_hours": (409, "That is outside the dentist's working hours."),
    "time_off": (409, "There is leave or a closure at that time."),
    "not_a_dentist": (409, "This staff member does not see patients."),
    "checkup_needed": (409, "This patient needs a finished checkup first."),
    "checkup_has_no_jobs": (409, "Treatments cannot be added to a checkup. Book a treatment visit."),
    "job_not_open": (409, "This treatment is already finished or cancelled."),
    "bad_status": (409, "The visit cannot change that way from its current status."),
    "already_exists": (409, "That already exists."),
    "overpaid": (409, "That is more than the balance."),
    "day_closed": (409, "The cash for that day is already closed."),
    "too_late_to_change": (409, "It is too late to change this visit online. Please call the clinic."),
    "change_not_allowed": (409, "This visit cannot be changed online. Please call the clinic."),
    "slot_not_available": (409, "That time is no longer free. Please choose another."),
    "request_already_waiting": (409, "The clinic already has a request for this visit."),
    "request_already_answered": (409, "This request was already answered."),
    "invalid": (422, "Please check the form."),
    "locked": (423, "Too many wrong passwords. Try again in 15 minutes."),
    "slow_down": (429, "Too many tries. Wait a minute and try again."),
}


class AppError(HTTPException):
    def __init__(self, code: str, message: str | None = None, fields: dict[str, str] | None = None):
        status, default = CODES[code]
        self.code, self.message, self.fields = code, message or default, fields
        super().__init__(status, self.message)


def invalid(field: str, message: str) -> AppError:
    return AppError("invalid", message, {field: message})


UNIQUE = {
    "auth_users.username": ("already_exists", "That username is taken."),
    "catalog_procedures.": ("already_exists", "A procedure with that name is already on the price list."),
    "bill_cash_closings.": ("day_closed", None),
    "sched_change_requests.": ("request_already_waiting", None),
    "followup_followups.": ("already_exists", "That follow-up is already on the list."),
}


def from_database(error: sqlite3.Error) -> Exception:
    """The one place where a database refusal becomes an API error."""
    text = str(error)
    code = re.match(r"\w*", text).group()
    if code in CODES:  # raised by our own triggers
        return AppError(code)
    if text.startswith("FOREIGN KEY"):
        return AppError("not_found")
    if text.startswith("UNIQUE"):
        return AppError(*next((v for k, v in UNIQUE.items() if k in text), ("already_exists", None)))
    if text.startswith("CHECK"):
        return AppError("invalid")
    if "locked" in text:
        return AppError("slow_down", "The system is busy. Please try again.")
    return error


def error_response(error: AppError) -> JSONResponse:
    body = {"code": error.code, "message": error.message}
    if error.code == "invalid":
        body["fields"] = error.fields or {}
    return JSONResponse({"error": body}, error.status_code)


def handle_http(request, error: HTTPException) -> JSONResponse:
    if isinstance(error, AppError):
        return error_response(error)
    if error.status_code in (404, 405):
        return error_response(AppError("not_found"))
    return error_response(AppError("invalid", "The request could not be read."))


FRIENDLY = {
    "missing": "This is required.",
    "extra_forbidden": "Unknown field.",
    "string_too_short": "This is too short.",
    "string_too_long": "This is too long.",
    "int_type": "Enter a whole number.",
    "int_parsing": "Enter a whole number.",
}


def handle_validation(request, error: RequestValidationError) -> JSONResponse:
    fields = {}
    for problem in error.errors():
        where = [str(p) for p in problem["loc"][1:]] or ["body"]
        message = FRIENDLY.get(problem["type"]) or problem["msg"].removeprefix("Value error, ")
        fields.setdefault(".".join(where), message)
    return error_response(AppError("invalid", fields=fields))
