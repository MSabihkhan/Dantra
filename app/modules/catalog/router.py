from fastapi import APIRouter

from app.core.security import allow, provide
from app.core.types import Id
from app.modules.catalog.schemas import ProcedureIn, ProcedureOut, ProcedurePatch
from app.modules.catalog.service import CatalogService

router = APIRouter(prefix="/procedures", tags=["catalog"])
SERVICE = provide(CatalogService)


@router.get("", response_model=list[ProcedureOut], dependencies=allow("catalog.read"))
def procedures(include_inactive: bool = False, service: CatalogService = SERVICE):
    return service.list(include_inactive)


@router.post("", response_model=ProcedureOut, status_code=201, dependencies=allow("catalog.manage"))
def add(data: ProcedureIn, service: CatalogService = SERVICE):
    return service.add(data.model_dump())


@router.patch("/{procedure_id}", response_model=ProcedureOut, dependencies=allow("catalog.manage"))
def update(procedure_id: Id, data: ProcedurePatch, service: CatalogService = SERVICE):
    return service.update(procedure_id, data.model_dump(exclude_unset=True))
