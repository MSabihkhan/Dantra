from app.core.base import BaseRepository


def _columns(procedure: dict) -> dict:
    return {"name": procedure["name"], "price": procedure["default_price"], "sessions": procedure["default_sessions"],
            "minutes": procedure["default_minutes"], "follow_up_days": procedure["follow_up_days"],
            "active": procedure["active"]}


class CatalogRepository(BaseRepository):
    def procedures(self, include_inactive: bool) -> list[dict]:
        return self.all("list_procedures", include_inactive=include_inactive)

    def procedure(self, procedure_id: int) -> dict:
        return self.must("get_procedure", procedure=procedure_id)

    def add(self, procedure: dict) -> int:
        return self.one("create_procedure", **_columns(procedure))["id"]

    def update(self, procedure: dict) -> None:
        self.must("update_procedure", procedure=procedure["id"], **_columns(procedure))
