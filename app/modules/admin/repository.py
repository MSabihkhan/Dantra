import json

from app.core.base import BaseRepository


class AdminRepository(BaseRepository):
    def pilot(self, from_day: str, to_day: str) -> dict:
        days = {"from_day": from_day, "to_day": to_day}
        return self.one("pilot_visits", **days) | {"refusals": self.all("pilot_refusals", **days)}

    def patients(self) -> list[dict]:
        return self.all("export_patients")

    def payments(self) -> list[dict]:
        return self.all("export_payments")

    def history(self, table: str, row_id: int) -> list[dict]:
        rows = self.all("record_history", table=table, row=row_id)
        return [r | {k: r[k] and json.loads(r[k]) for k in ("old_row", "new_row")} for r in rows]
