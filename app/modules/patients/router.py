from typing import Annotated

from fastapi import APIRouter, Form, Query, UploadFile
from fastapi.responses import FileResponse

from app.core.security import allow, provide
from app.core.types import Created, Id, Line
from app.modules.patients import schemas as s
from app.modules.patients.service import PatientService

router = APIRouter(tags=["patients"])
SERVICE = provide(PatientService)


@router.get("/patients", response_model=list[s.PatientFound], dependencies=allow("patients"))
def search(q: Annotated[str, Query(max_length=100)] = "", service: PatientService = SERVICE):
    return service.search(q)


@router.post("/patients", response_model=s.PatientOut, status_code=201, dependencies=allow("patients"))
def register(data: s.PatientIn, service: PatientService = SERVICE):
    return service.register(data.model_dump())


@router.get("/patients/{patient_id}", response_model=s.PatientOut, dependencies=allow("patients"))
def get(patient_id: Id, service: PatientService = SERVICE):
    return service.get(patient_id)


@router.patch("/patients/{patient_id}", response_model=s.PatientOut, dependencies=allow("patients"))
def update(patient_id: Id, data: s.PatientPatch, service: PatientService = SERVICE):
    return service.update(patient_id, data.model_dump(exclude_unset=True))


@router.get("/patients/{patient_id}/visits", response_model=list[s.PatientVisit], dependencies=allow("patients"))
def visits(patient_id: Id, service: PatientService = SERVICE):
    return service.visits(patient_id)


@router.get("/patients/{patient_id}/chart", response_model=list[s.ToothOut], dependencies=allow("chart"))
def chart(patient_id: Id, service: PatientService = SERVICE):
    return service.chart(patient_id)


@router.post("/patients/{patient_id}/findings", response_model=Created, status_code=201, dependencies=allow("chart"))
def add_finding(patient_id: Id, data: s.FindingIn, service: PatientService = SERVICE):
    return service.add_finding(patient_id, data.model_dump())


@router.get("/patients/{patient_id}/files", response_model=list[s.FileOut], dependencies=allow("patients"))
def files(patient_id: Id, service: PatientService = SERVICE):
    return service.files(patient_id)


@router.post("/patients/{patient_id}/files", response_model=Created, status_code=201, dependencies=allow("patients"))
def attach_file(patient_id: Id, file: UploadFile, kind: Annotated[s.FileKind, Form()],
                note: Annotated[Line | None, Form()] = None, service: PatientService = SERVICE):
    return service.attach_file(patient_id, file.file, kind, note)


@router.get("/files/{file_id}", dependencies=allow("patients"))
def download(file_id: Id, service: PatientService = SERVICE):
    path, media_type = service.file(file_id)
    return FileResponse(path, media_type=media_type, content_disposition_type="inline", filename=f"file-{file_id}{path.suffix}")
