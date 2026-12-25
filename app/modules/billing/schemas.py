from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

from app.core.types import Amount, Day, Id, Line, Method, Money, Request, Stamp

Category = Literal["lab", "material", "salary", "rent", "utility", "equipment", "other"]
Month = Annotated[str, StringConstraints(pattern=r"^[0-9]{4}-[0-9]{2}$")]


class PaymentLine(Request):
    job_id: Id
    amount: Amount


RequestKey = Annotated[str, Field(pattern=r"^[A-Za-z0-9-]{16,64}$")]


class PaymentIn(Request):
    branch_id: Id
    method: Method
    reference: Line | None = None
    request_key: RequestKey | None = None
    lines: Annotated[list[PaymentLine], Field(min_length=1, max_length=50)]


class VoidIn(Request):
    reason: Line


class RefundIn(Request):
    branch_id: Id
    job_id: Id
    amount: Amount
    method: Method
    reason: Line
    request_key: RequestKey | None = None


class ReceiptLine(BaseModel):
    procedure: str
    tooth: str | None
    amount: int
    balance: int


class ReceiptOut(BaseModel):
    receipt_no: int
    paid_at: Stamp
    patient: str
    clinic: str
    method: Method
    lines: list[ReceiptLine]
    total: int


class PaymentOut(BaseModel):
    id: int
    receipt_no: int
    patient_id: int
    patient: str
    procedure: str
    amount: int
    method: Method
    paid_at: Stamp
    voided: bool
    void_reason: str | None


class StatementLine(BaseModel):
    job_id: int
    procedure: str
    tooth: str | None
    net_price: int
    paid: int
    balance: int


class StatementOut(BaseModel):
    lines: list[StatementLine]
    payments: list[PaymentOut]
    balance: int


class DuesOut(BaseModel):
    patient_id: int
    full_name: str
    phone: str
    owed: int


class ExpenseIn(Request):
    branch_id: Id
    category: Category
    description: Line | None = None
    amount: Amount
    method: Method
    spent_on: Day


class ExpenseOut(BaseModel):
    id: int
    category: Category
    description: str | None
    amount: int
    method: Method


class ClosingIn(Request):
    branch_id: Id
    day: Day
    opening_cash: Money
    counted_cash: Money
    note: Line | None = None


class ClosingOut(BaseModel):
    expected_cash: int
    counted_cash: int
    difference: int


class MoneyOut(BaseModel):
    method: Method
    money_in: int
    money_out: int
    net: int


class VisitCount(BaseModel):
    status: str
    visits: int


class DailyOut(BaseModel):
    money: list[MoneyOut]
    visits: list[VisitCount]
    closing: ClosingOut | None


class MonthOut(BaseModel):
    month: Month
    income: int
    expense: int
    profit: int
