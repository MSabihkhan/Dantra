from app.core.base import BaseService
from app.core.errors import AppError, invalid
from app.modules.billing.repository import BillingRepository


def _check_day_open(repo: BillingRepository, branch_id: int, day: str, method: str) -> None:
    """A closing counts the cash drawer, so only cash is frozen; a late bank transfer can still be entered."""
    if method == "cash" and repo.closing(branch_id, day):
        raise AppError("day_closed")


def _receipt(repo: BillingRepository, receipt_no: int) -> dict:
    lines = repo.receipt(receipt_no)
    if not lines:
        raise AppError("not_found")
    first = lines[0]
    return {"receipt_no": receipt_no, "paid_at": first["paid_at"], "patient": first["full_name"],
            "clinic": first["clinic"], "method": first["method"], "lines": lines,
            "total": sum(line["amount"] for line in lines)}


class BillingService(BaseService[BillingRepository]):
    repository = BillingRepository

    def _timestamp(self) -> str:
        return self.now().strftime("%Y-%m-%d %H:%M:%S")

    # ----- Payments -----
    def take_payment(self, branch_id: int, method: str, reference: str | None, lines: list[dict],
                     request_key: str | None = None) -> dict:
        paid_at = self._timestamp()
        if len({line["job_id"] for line in lines}) < len(lines):
            raise invalid("lines", "The same treatment is listed twice.")
        with self.write() as repo:
            if saved := request_key and repo.receipt_for_key(request_key):
                return _receipt(repo, saved)
            repo.branch(branch_id)
            _check_day_open(repo, branch_id, paid_at[:10], method)
            jobs = [repo.job(line["job_id"]) for line in lines]
            if len({job["patient_id"] for job in jobs}) > 1:
                raise invalid("lines", "One receipt can only be for one patient.")
            if any(line["amount"] > job["balance"] for line, job in zip(lines, jobs)):
                raise AppError("overpaid")
            return self._saved(repo, request_key, repo.take_payment(branch_id, self.principal.staff_id, method, reference,
                                                                    lines, paid_at))

    @staticmethod
    def _saved(repo: BillingRepository, request_key: str | None, receipt_no: int) -> dict:
        if request_key:
            repo.remember_key(request_key, receipt_no)
        return _receipt(repo, receipt_no)

    def refund(self, branch_id: int, job_id: int, amount: int, method: str, reason: str,
               request_key: str | None = None) -> dict:
        paid_at = self._timestamp()
        with self.write() as repo:
            if saved := request_key and repo.receipt_for_key(request_key):
                return _receipt(repo, saved)
            repo.branch(branch_id)
            _check_day_open(repo, branch_id, paid_at[:10], method)
            if amount > repo.job(job_id)["paid"]:
                raise AppError("overpaid", "That is more than the patient has paid.")
            return self._saved(repo, request_key, repo.refund(branch_id, self.principal.staff_id, job_id, amount, method,
                                                              reason, paid_at))

    def void(self, payment_id: int, reason: str) -> None:
        with self.write() as repo:
            payment = repo.payment(payment_id)
            if payment["voided"]:
                raise AppError("bad_status", "This payment is already voided.")
            _check_day_open(repo, payment["branch_id"], payment["paid_at"][:10], payment["method"])
            repo.void(payment_id, self.principal.staff_id, reason)
            job = repo.job(payment["job_id"])
            if job["paid"] < 0:
                raise AppError("overpaid", "This payment was already refunded. Void the refund first.")
            if payment["amount"] < 0 and job["balance"] < 0 and job["status"] != "cancelled":
                raise AppError("overpaid", "Without this refund the patient would have paid too much.")

    def receipt(self, receipt_no: int) -> dict:
        with self.read() as repo:
            return _receipt(repo, receipt_no)

    def payments(self, branch_id: int, day: str) -> list[dict]:
        with self.read() as repo:
            repo.branch(branch_id)
            return repo.day_payments(branch_id, day)

    def statement(self, patient_id: int) -> dict:
        with self.read() as repo:
            repo.patient(patient_id)
            lines = repo.statement(patient_id)
            return {"lines": lines, "payments": repo.patient_payments(patient_id),
                    "balance": sum(line["balance"] for line in lines)}

    def dues(self) -> list[dict]:
        with self.read() as repo:
            return repo.dues()

    # ----- Expenses and the day's cash -----
    def expenses(self, branch_id: int, day: str) -> list[dict]:
        with self.read() as repo:
            repo.branch(branch_id)
            return repo.day_expenses(branch_id, day)

    def add_expense(self, branch_id: int, category: str, description: str | None, amount: int, method: str,
                    spent_on: str) -> dict:
        self._not_future("spent_on", spent_on)
        with self.write() as repo:
            repo.branch(branch_id)
            _check_day_open(repo, branch_id, spent_on, method)
            return {"id": repo.add_expense(branch_id, self.principal.staff_id, category, description, amount, method,
                                           spent_on)}

    def _not_future(self, field: str, day: str) -> None:
        if day > self.today():
            raise invalid(field, "This date is in the future.")

    def daily(self, branch_id: int, day: str) -> dict:
        with self.read() as repo:
            repo.branch(branch_id)
            return {"money": repo.daily_money(branch_id, day), "visits": repo.daily_visits(branch_id, day),
                    "closing": repo.closing(branch_id, day)}

    def close_day(self, branch_id: int, day: str, opening_cash: int, counted_cash: int, note: str | None) -> dict:
        self._not_future("day", day)
        with self.write() as repo:
            repo.branch(branch_id)
            return repo.close_day(branch_id, self.principal.staff_id, day, opening_cash, counted_cash, note)

    def monthly(self) -> list[dict]:
        with self.read() as repo:
            return repo.monthly()
