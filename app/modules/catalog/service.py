from app.core.base import BaseService
from app.modules.catalog.repository import CatalogRepository


class CatalogService(BaseService[CatalogRepository]):
    repository = CatalogRepository

    def list(self, include_inactive: bool) -> list[dict]:
        with self.read() as repo:
            return repo.procedures(include_inactive)

    def add(self, data: dict) -> dict:
        with self.write() as repo:
            return repo.procedure(repo.add(data))

    def update(self, procedure_id: int, changes: dict) -> dict:
        with self.write() as repo:
            repo.update(repo.procedure(procedure_id) | changes)
            return repo.procedure(procedure_id)
