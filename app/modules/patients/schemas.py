from typing import Annotated, Literal

from pydantic import BaseModel, StringConstraints

from app.core.types import Email, Line, Name, PastDay, Phone, Request, Stamp, Text, Tooth

Gender = Literal["male", "female", "other"]
FileKind = Literal["xray", "photo", "document"]


class PatientIn(Request):
    full_name: Name
    phone: Phone
    email: Email | None = None
    gender: Gender | None = None
    date_of_birth: PastDay | None = None
    address: Line | None = None
    medical_alerts: Text | None = None
    contact_consent: bool


class PatientPatch(PatientIn):  # a field that is left out keeps its value
    full_name: Name = None
    phone: Phone = None
    contact_consent: bool = None


class PatientFound(BaseModel):
    id: int
    patient_no: int
    full_name: str
    phone: str
    medical_alerts: str | None


class PatientOut(PatientFound):
    email: str | None
    gender: Gender | None
    date_of_birth: str | None
    address: str | None
    contact_consent: bool
    created_at: Stamp


class PatientVisit(BaseModel):
    id: int
    kind: str
    starts_at: str
    ends_at: str
    status: str
    dentist: str
    treatments: str | None
    complaint: str | None
    notes: str | None


class ToothOut(BaseModel):
    tooth: str
    condition: str | None
    work: str | None


class FindingIn(Request):
    tooth: Tooth
    surface: Annotated[str, StringConstraints(pattern=r"^[MODBL]{1,5}$")] | None = None
    condition: Literal["caries", "filled", "crown", "missing", "root_canal", "fracture", "mobile", "implant", "other"]
    note: Text | None = None


class FileOut(BaseModel):
    id: int
    kind: FileKind
    note: str | None
    uploaded_at: Stamp
