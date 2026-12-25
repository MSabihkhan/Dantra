import csv
import io

from app.core.base import BaseService
from app.modules.admin.repository import AdminRepository


def _cell(value):
    """Spreadsheets run text that starts with these characters as a formula; a leading quote stops that."""
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


def to_csv(columns: list[str], rows: list[dict]) -> str:
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(columns)
    writer.writerows([_cell(row[c]) for c in columns] for row in rows)
    return "\ufeff" + out.getvalue()  # the mark lets Excel read Urdu names


class AdminService(BaseService[AdminRepository]):
    repository = AdminRepository

    def pilot(self, from_day: str, to_day: str) -> dict:
        with self.read() as repo:
            return repo.pilot(from_day, to_day)

    def patients_csv(self) -> str:
        with self.read() as repo:
            return to_csv(["patient_no", "full_name", "phone", "email", "gender", "date_of_birth", "address", "medical_alerts",
                           "created_at"], repo.patients())

    def payments_csv(self) -> str:
        with self.read() as repo:
            return to_csv(["receipt_no", "paid_at", "patient_no", "full_name", "amount", "method", "voided_at"],
                          repo.payments())

    def history(self, table: str, row_id: int) -> list[dict]:
        with self.read() as repo:
            return repo.history(table, row_id)
