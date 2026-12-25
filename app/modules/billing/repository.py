import json

from app.core.base import BaseRepository


class BillingRepository(BaseRepository):
    def take_payment(self, branch_id: int, staff_id: int, method: str, reference: str | None, lines: list[dict],
                     paid_at: str) -> int:
        receipt_no = self.next_number("receipt")
        self.all("take_payment", branch=branch_id, staff=staff_id, method=method, reference=reference,
                 receipt_no=receipt_no, paid_at=paid_at,
                 lines=json.dumps([{"job": line["job_id"], "amount": line["amount"]} for line in lines]))
        return receipt_no

    def refund(self, branch_id: int, staff_id: int, job_id: int, amount: int, method: str, reason: str,
               paid_at: str) -> int:
        receipt_no = self.next_number("receipt")
        self.one("refund", branch=branch_id, staff=staff_id, job=job_id, amount=amount, method=method, reason=reason,
                 receipt_no=receipt_no, paid_at=paid_at)
        return receipt_no

    def receipt_for_key(self, key: str) -> int | None:
        row = self.one("receipt_for_key", request_key=key)
        return row and row["receipt_no"]

    def remember_key(self, key: str, receipt_no: int) -> None:
        self.one("remember_key", request_key=key, receipt_no=receipt_no)

    def receipt(self, receipt_no: int) -> list[dict]:
        return self.all("receipt", receipt_no=receipt_no)

    def payment(self, payment_id: int) -> dict:
        return self.must("get_payment", payment=payment_id)

    def void(self, payment_id: int, staff_id: int, reason: str) -> None:
        self.must("void_payment", payment=payment_id, staff=staff_id, reason=reason)

    def day_payments(self, branch_id: int, day: str) -> list[dict]:
        return self.all("day_payments", branch=branch_id, day=day)

    def patient_payments(self, patient_id: int) -> list[dict]:
        return self.all("patient_payments", patient=patient_id)

    def statement(self, patient_id: int) -> list[dict]:
        return self.all("patient_statement", patient=patient_id)

    def dues(self) -> list[dict]:
        return self.all("outstanding_dues")

    def day_expenses(self, branch_id: int, day: str) -> list[dict]:
        return self.all("day_expenses", branch=branch_id, day=day)

    def add_expense(self, branch_id: int, staff_id: int, category: str, description: str | None, amount: int,
                    method: str, spent_on: str) -> int:
        return self.one("add_expense", branch=branch_id, staff=staff_id, category=category, description=description,
                        amount=amount, method=method, day=spent_on)["id"]

    def daily_money(self, branch_id: int, day: str) -> list[dict]:
        return self.all("daily_summary", branch=branch_id, day=day)

    def daily_visits(self, branch_id: int, day: str) -> list[dict]:
        return self.all("daily_visits", branch=branch_id, day=day)

    def closing(self, branch_id: int, day: str) -> dict | None:
        return self.one("get_closing", branch=branch_id, day=day)

    def close_day(self, branch_id: int, staff_id: int, day: str, opening_cash: int, counted_cash: int,
                  note: str | None) -> dict:
        return self.one("close_cash_day", branch=branch_id, staff=staff_id, day=day, opening=opening_cash,
                        counted=counted_cash, note=note)

    def monthly(self) -> list[dict]:
        return self.all("monthly_profit")
