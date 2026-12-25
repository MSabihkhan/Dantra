"""Who may do what. Anything not listed here is refused."""
from dataclasses import dataclass

from app.core.errors import AppError

EVERYONE = {"owner", "dentist", "receptionist"}


@dataclass(frozen=True, kw_only=True)
class Principal:
    """The logged-in staff member, or the patient behind a portal link. clinic_id only ever comes from here."""
    staff_id: int | None  # empty = a patient, or the server's command line
    clinic_id: int
    role: str
    user_id: int | None = None
    token_id: int | None = None
    must_change_password: bool = False
    read_only: bool = False
    patient_id: int | None = None  # only for role "patient", from the portal session


class PermissionPolicy:
    ROLES = {
        "account": EVERYONE,  # me, password, logout: also while a password change is due
        "two_step": EVERYONE,
        "clinic.read": EVERYONE,
        "clinic.manage": {"owner"},
        "patients": EVERYONE,
        "chart": {"owner", "dentist"},
        "catalog.read": EVERYONE,
        "catalog.manage": {"owner"},
        "jobs": EVERYONE,
        "jobs.finish": {"owner", "dentist"},
        "jobs.discount": {"owner"},
        "schedule": EVERYONE,
        "visit_notes": {"owner", "dentist"},
        "billing": {"owner", "receptionist"},
        "billing.correct": {"owner"},
        "followups": EVERYONE,
        "followups.dues": {"owner", "receptionist"},
        "reports": {"owner"},
        "portal": {"patient"},  # and nothing else is open to patients
        "control": {"admin"},  # us, not a clinic; and nothing else is open to an admin
    }

    @classmethod
    def allows(cls, principal: Principal, permission: str) -> bool:
        return principal.role in cls.ROLES[permission]

    @classmethod
    def require(cls, principal: Principal, permission: str) -> None:
        if principal.must_change_password and permission != "account":
            raise AppError("password_change_required")
        if not cls.allows(principal, permission):
            raise AppError("forbidden")
