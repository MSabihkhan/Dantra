from typing import Annotated

from fastapi import APIRouter, Query, Response

from app.core.security import allow, provide
from app.core.types import Day, Id
from app.modules.admin.schemas import AuditOut, PilotOut
from app.modules.admin.service import AdminService

router = APIRouter(tags=["admin"])
SERVICE = provide(AdminService)


def _download(text: str, name: str) -> Response:
    return Response(text.encode("utf-8"), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.get("/reports/pilot", response_model=PilotOut, dependencies=allow("reports"))
def pilot(from_day: Annotated[Day, Query(alias="from")], to_day: Annotated[Day, Query(alias="to")],
          service: AdminService = SERVICE):
    return service.pilot(from_day, to_day)


@router.get("/export/patients.csv", dependencies=allow("reports"))
def patients_csv(service: AdminService = SERVICE):
    return _download(service.patients_csv(), "patients.csv")


@router.get("/export/payments.csv", dependencies=allow("reports"))
def payments_csv(service: AdminService = SERVICE):
    return _download(service.payments_csv(), "payments.csv")


@router.get("/audit", response_model=list[AuditOut], dependencies=allow("reports"))
def history(table: Annotated[str, Query(max_length=60)], row_id: Id, service: AdminService = SERVICE):
    return service.history(table, row_id)
