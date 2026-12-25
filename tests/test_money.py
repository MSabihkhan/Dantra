import csv
import io
from concurrent.futures import ThreadPoolExecutor

from tests.conftest import MONDAY, login, refused

RECEIPT = {"receipt_no", "paid_at", "patient", "clinic", "method", "lines", "total"}
PAYMENT = {"id", "receipt_no", "patient_id", "patient", "procedure", "amount", "method", "paid_at", "voided", "void_reason"}


def refund(clinic, job, amount, method="cash"):
    return clinic.call("POST", "/refunds", {"branch_id": clinic.branch, "job_id": job, "amount": amount, "method": method,
                                            "reason": "Overcharged"})


def close(clinic, day=MONDAY, counted=0):
    return clinic.call("POST", "/cash-closings", {"branch_id": clinic.branch, "day": day, "opening_cash": 1000,
                                                  "counted_cash": counted}, clinic.desk)


def expense(clinic, method="cash", day=MONDAY):
    return clinic.call("POST", "/expenses", {"branch_id": clinic.branch, "category": "lab", "amount": 500, "method": method,
                                             "spent_on": day}, clinic.desk)


def test_one_receipt_for_two_treatments(clinic):
    patient = clinic.patient()
    filling, scaling = clinic.job(patient, tooth="36"), clinic.job(patient, clinic.scaling)
    receipt = clinic.pay((filling, 5000), (scaling, 4000), reference="EP-1", method="mobile_wallet").json()
    assert set(receipt) == RECEIPT and receipt["total"] == 9000 and receipt["patient"] == "Ali Raza"
    assert receipt["lines"][0] == {"procedure": "Filling", "tooth": "36", "amount": 5000, "balance": 1000}
    assert receipt["paid_at"] == f"{MONDAY} 09:00"
    assert clinic.get(f"/receipts/{receipt['receipt_no']}", clinic.desk) == receipt
    payments = clinic.get("/payments", clinic.desk, branch_id=clinic.branch, day=MONDAY)
    assert [p["amount"] for p in payments] == [5000, 4000] and set(payments[0]) == PAYMENT and payments[0]["voided"] is False
    statement = clinic.get(f"/patients/{patient}/statement", clinic.desk)
    assert set(statement) == {"lines", "payments", "balance"} and statement["balance"] == 1000
    assert set(statement["lines"][0]) == {"job_id", "procedure", "tooth", "net_price", "paid", "balance"}
    assert clinic.get("/dues", clinic.desk) == [{"patient_id": patient, "full_name": "Ali Raza", "phone": "+923001234567",
                                                 "owed": 1000}]


def test_payment_rules(clinic):
    patient = clinic.patient()
    job, sara = clinic.job(patient), clinic.job(clinic.patient("Sara"))
    refused(clinic.pay((job, 6001)), "overpaid")
    refused(clinic.pay((job, 0)), "invalid")
    refused(clinic.pay((job, -5)), "invalid")
    refused(clinic.pay((job, 1.5)), "invalid")
    refused(clinic.pay((job, "100")), "invalid")
    refused(clinic.pay((job, 2**70)), "invalid")
    refused(clinic.pay(), "invalid")
    refused(clinic.pay((job, 1), (sara, 1)), "invalid")
    refused(clinic.pay((job, 1), (job, 1)), "invalid")
    assert clinic.pay((job, 100)).json()["receipt_no"] == 1, "refused payments use no receipt number"


def test_paying_twice_at_once(clinic):
    job = clinic.job(clinic.patient())
    with ThreadPoolExecutor(6) as pool:
        answers = list(pool.map(lambda _: clinic.pay((job, 6000)).status_code, range(6)))
    assert sorted(answers) == [201] + [409] * 5


def test_refund_and_void(clinic):
    job = clinic.job(clinic.patient())
    clinic.pay((job, 5000))
    refused(refund(clinic, job, 5001), "overpaid")
    answer = refund(clinic, job, 5000)
    assert answer.status_code == 201 and answer.json()["total"] == -5000
    paid, back = clinic.get("/payments", branch_id=clinic.branch, day=MONDAY)
    void = lambda payment: clinic.call("POST", f"/payments/{payment['id']}/void", {"reason": "Typed twice"})
    refused(void(paid), "overpaid")
    clinic.pay((job, 6000))
    refused(void(back), "overpaid")
    last = clinic.get("/payments", branch_id=clinic.branch, day=MONDAY)[-1]
    assert void(last).status_code == 204
    refused(void(last), "bad_status")
    assert void(back).status_code == 204
    voided = clinic.get("/payments", branch_id=clinic.branch, day=MONDAY)[-1]
    assert (voided["voided"], voided["void_reason"]) == (True, "Typed twice")
    refused(clinic.call("GET", f"/receipts/{last['receipt_no']}"), "not_found")
    history = clinic.get("/audit", table="bill_payments", row_id=last["id"])
    assert history[0]["action"] == "VOID"


def test_discounts(clinic):
    patient = clinic.patient()
    body = {"patient_id": patient, "procedure_id": clinic.filling, "checkup_skip_reason": "x"}
    refused(clinic.call("POST", "/jobs", body | {"discount": 1}, clinic.desk), "forbidden")
    refused(clinic.call("POST", "/jobs", body | {"discount": 6001}), "invalid")
    job = clinic.post("/jobs", **body, discount=1000)
    assert job["balance"] == 5000
    clinic.pay((job["id"], 3000))
    change = lambda amount: clinic.call("PATCH", f"/jobs/{job['id']}/discount", {"discount": amount})
    assert change(3000).json()["balance"] == 0
    refused(change(3001), "overpaid")
    refused(change(6001), "invalid")
    clinic.call("POST", f"/jobs/{job['id']}/cancel")
    refused(change(0), "job_not_open")
    assert clinic.get(f"/patients/{patient}/statement")["balance"] == -3000, "credit until refunded"
    assert refund(clinic, job["id"], 3000).status_code == 201


def test_closing_the_day_freezes_its_cash(clinic, clock):
    job = clinic.job(clinic.patient())
    clinic.pay((job, 2000))
    payment = clinic.get("/payments", branch_id=clinic.branch, day=MONDAY)[0]["id"]
    assert expense(clinic).status_code == 201
    row = clinic.get("/expenses", clinic.desk, branch_id=clinic.branch, day=MONDAY)[0]
    assert set(row) == {"id", "category", "description", "amount", "method"}
    refused(expense(clinic, day="2027-01-05"), "invalid")
    refused(close(clinic, "2027-01-05"), "invalid")
    closing = close(clinic, counted=2400)
    assert closing.json() == {"expected_cash": 2500, "counted_cash": 2400, "difference": -100}
    refused(close(clinic), "day_closed")
    refused(clinic.pay((job, 100)), "day_closed")
    refused(expense(clinic), "day_closed")
    refused(refund(clinic, job, 100), "day_closed")
    refused(clinic.call("POST", f"/payments/{payment}/void", {"reason": "x"}), "day_closed")
    assert clinic.pay((job, 100), method="card").status_code == 201, "the drawer count does not change"
    daily = clinic.get("/reports/daily", clinic.desk, branch_id=clinic.branch, day=MONDAY)
    assert daily["closing"] == closing.json()
    assert daily["money"] == [{"method": "card", "money_in": 100, "money_out": 0, "net": 100},
                              {"method": "cash", "money_in": 2000, "money_out": 500, "net": 1500}]
    clock.add(days=1)
    clinic.desk = clinic.owner = login(clinic.app, "owner")
    assert clinic.pay((job, 100)).status_code == 201
    refused(clinic.call("POST", f"/payments/{payment}/void", {"reason": "x"}), "day_closed")
    assert clinic.get("/reports/monthly") == [{"month": "2027-01", "income": 2200, "expense": 500, "profit": 1700}]


def test_followups(clinic):
    patient = clinic.patient()
    job = clinic.job(patient, clinic.procedure("Crown", 100, follow_up_days=30))
    clinic.call("POST", f"/jobs/{job}/complete")
    assert clinic.call("POST", "/followups/queue-dues", who=clinic.desk).json() == {"created": 1}
    assert clinic.call("POST", "/followups/queue-dues").json() == {"created": 0}
    due = clinic.get("/followups/due", clinic.desk)
    assert "dues" in [d["reason"] for d in due]
    assert set(due[0]) == {"id", "reason", "due_on", "patient_id", "full_name", "phone", "procedure"}
    refused(clinic.call("POST", "/followups", {"patient_id": patient, "job_id": job, "due_on": MONDAY, "reason": "dues"}),
            "already_exists")
    shut = lambda: clinic.call("POST", f"/followups/{due[0]['id']}/close", {"status": "done", "outcome": "Will pay"})
    assert shut().status_code == 204
    refused(shut(), "bad_status")


def test_exports_are_safe_in_a_spreadsheet(clinic):
    patient = clinic.patient("=HYPERLINK(\"http://evil\")", address="@SUM(A1)", medical_alerts="-1+1")
    clinic.patient("علی رضا")
    clinic.pay((clinic.job(patient), 100))
    answer = clinic.owner.get("/api/v1/export/patients.csv")
    assert answer.content.startswith(b"\xef\xbb\xbf") and "attachment" in answer.headers["content-disposition"]
    rows = list(csv.DictReader(io.StringIO(answer.content.decode("utf-8-sig"))))
    assert rows[0]["full_name"].startswith("'=") and rows[0]["address"] == "'@SUM(A1)" and rows[0]["medical_alerts"] == "'-1+1"
    assert rows[0]["phone"] == "'+923001234567" and rows[1]["full_name"] == "علی رضا"
    payments = clinic.owner.get("/api/v1/export/payments.csv").content.decode("utf-8-sig")
    assert "'=HYPERLINK" in payments and ",100,cash," in payments


def test_saving_again_after_a_dropped_connection_takes_the_money_once(clinic):
    job = clinic.job(clinic.patient())
    pay = {"branch_id": clinic.branch, "method": "cash", "lines": [{"job_id": job, "amount": 1000}], "request_key": "a" * 32}
    first, again = clinic.call("POST", "/payments", pay), clinic.call("POST", "/payments", pay)
    assert first.status_code == again.status_code == 201 and first.json() == again.json()
    back = {"branch_id": clinic.branch, "method": "cash", "job_id": job, "amount": 300, "reason": "x", "request_key": "b" * 32}
    assert clinic.call("POST", "/refunds", back).json() == clinic.call("POST", "/refunds", back).json()
    assert [p["amount"] for p in clinic.get("/payments", branch_id=clinic.branch, day=MONDAY)].count(1000) == 1
    assert sum(p["amount"] for p in clinic.get("/payments", branch_id=clinic.branch, day=MONDAY)) == 700
    assert clinic.call("POST", "/payments", pay | {"request_key": "c" * 32}).status_code == 201  # a new payment still works
