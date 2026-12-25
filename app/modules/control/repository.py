import json

from app.core.base import BaseRepository
from app.core.errors import AppError


class ControlRepository(BaseRepository):
    def clinics(self) -> list[dict]:
        return self.all("list_clinics")

    def clinic(self, clinic_id: int) -> dict:
        clinic = next((c for c in self.clinics() if c["id"] == clinic_id), None)
        if clinic is None:
            raise AppError("not_found")
        return clinic

    def log(self, admin_id: int, action: str, clinic_id: int | None = None, **detail) -> None:
        self.one("add_control_log", admin=admin_id, about=clinic_id, action=action, detail=json.dumps(detail))
