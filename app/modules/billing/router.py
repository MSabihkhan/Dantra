from fastapi import APIRouter

from app.core.security import allow, provide
from app.core.types import Created, Day, Id
from app.modules.billing import schemas as s
from app.modules.billing.service import BillingService

router = APIRouter(tags=["billing"])
SERVICE = provide(BillingService)


@router.get("/patients/{patient_id}/statement", response_model=s.StatementOut, dependencies=allow("billing"))
def statement(patient_id: Id, service: BillingService = SERVICE):
    return service.statement(patient_id)


@router.post("/payments", response_model=s.ReceiptOut, status_code=201, dependencies=allow("billing"))
def take_payment(data: s.PaymentIn, service: BillingService = SERVICE):
    return service.take_payment(**data.model_dump())


@router.get("/payments", response_model=list[s.PaymentOut], dependencies=allow("billing"))
def payments(branch_id: Id, day: Day, service: BillingService = SERVICE):
    return service.payments(branch_id, day)


@router.post("/payments/{payment_id}/void", status_code=204, dependencies=allow("billing.correct"))
def void(payment_id: Id, data: s.VoidIn, service: BillingService = SERVICE):
    service.void(payment_id, data.reason)


@router.get("/receipts/{receipt_no}", response_model=s.ReceiptOut, dependencies=allow("billing"))
def receipt(receipt_no: Id, service: BillingService = SERVICE):
    return service.receipt(receipt_no)


@router.post("/refunds", response_model=s.ReceiptOut, status_code=201, dependencies=allow("billing.correct"))
def refund(data: s.RefundIn, service: BillingService = SERVICE):
    return service.refund(**data.model_dump())


@router.get("/dues", response_model=list[s.DuesOut], dependencies=allow("billing"))
def dues(service: BillingService = SERVICE):
    return service.dues()


@router.get("/expenses", response_model=list[s.ExpenseOut], dependencies=allow("billing"))
def expenses(branch_id: Id, day: Day, service: BillingService = SERVICE):
    return service.expenses(branch_id, day)


@router.post("/expenses", response_model=Created, status_code=201, dependencies=allow("billing"))
def add_expense(data: s.ExpenseIn, service: BillingService = SERVICE):
    return service.add_expense(**data.model_dump())


@router.get("/reports/daily", response_model=s.DailyOut, dependencies=allow("billing"))
def daily(branch_id: Id, day: Day, service: BillingService = SERVICE):
    return service.daily(branch_id, day)


@router.post("/cash-closings", response_model=s.ClosingOut, status_code=201, dependencies=allow("billing"))
def close_day(data: s.ClosingIn, service: BillingService = SERVICE):
    return service.close_day(**data.model_dump())


@router.get("/reports/monthly", response_model=list[s.MonthOut], dependencies=allow("reports"))
def monthly(service: BillingService = SERVICE):
    return service.monthly()
