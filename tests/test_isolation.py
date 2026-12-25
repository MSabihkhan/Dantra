"""A second clinic tries every record of the first one. It must look as if nothing is there."""
import re

from tests.conftest import MONDAY, Clinic, refused
from tests.test_contract import ROUTES, same


def test_other_clinics_records_are_not_found(app, clinic, sql):
    a, b = clinic, Clinic(app, "other")
    patient = a.patient()
    job, visit = a.job(patient), a.book(patient)
    treatment = a.book(patient, "12:00", "12:30", kind="treatment", complaint=None, job_ids=[job])
    receipt = a.pay((job, 100)).json()["receipt_no"]
    a.pay((job, 100))
    payment = sql("select id from bill_payments")[0]["id"]
    file = a.owner.post(f"/api/v1/patients/{patient}/files", files={"file": ("x.pdf", b"%PDF-1.7")},
                        data={"kind": "document"}).json()["id"]
    followup = a.post("/followups", patient_id=patient, due_on=MONDAY, reason="recall")["id"]
    time_off = a.post("/time-off", starts_at="2027-02-01 10:00", ends_at="2027-02-01 11:00", reason="x")["id"]
    a.call("PUT", "/settings/portal", {"portal_enabled": True, "move_mode": "request", "cancel_mode": "request",
                                       "change_cutoff_hours": 0, "reminder_hours": 24})
    sql("insert into sched_change_requests (clinic_id, session_id, patient_id, kind) values (?,?,?,'cancel') returning id",
        a.id, visit, patient)
    request = sql("select id from sched_change_requests")[0]["id"]

    times = {"starts_at": f"{MONDAY} 15:00", "ends_at": f"{MONDAY} 15:30"}
    slot = times | {"dentist_id": b.dentist_id, "chair_id": b.chair}
    paths = {  # every route with an id in its path: the id, and a body that is fine otherwise
        "PATCH /branches/{}": (a.branch, {"name": "x"}),
        "PATCH /chairs/{}": (a.chair, {"name": "x"}),
        "PATCH /staff/{}": (a.dentist_id, {"full_name": "x"}),
        "POST /staff/{}/reset-password": (a.dentist_id, {"temporary_password": "long-enough-1"}),
        "PUT /working-hours/{}": (a.dentist_id, {"branch_id": b.branch, "valid_from": MONDAY, "hours": []}),
        "DELETE /time-off/{}": (time_off, None),
        "GET /patients/{}": (patient, None),
        "PATCH /patients/{}": (patient, {"full_name": "x"}),
        "GET /patients/{}/visits": (patient, None),
        "GET /patients/{}/jobs": (patient, None),
        "GET /patients/{}/chart": (patient, None),
        "POST /patients/{}/findings": (patient, {"tooth": "11", "condition": "caries"}),
        "GET /patients/{}/files": (patient, None),
        "POST /patients/{}/files": (patient, "file"),
        "GET /files/{}": (file, None),
        "GET /patients/{}/statement": (patient, None),
        "PATCH /procedures/{}": (a.filling, {"name": "x"}),
        "PATCH /jobs/{}/discount": (job, {"discount": 1}),
        "POST /jobs/{}/complete": (job, None),
        "POST /jobs/{}/cancel": (job, None),
        "GET /visits/{}": (visit, None),
        "PATCH /visits/{}/time": (visit, slot),
        "PATCH /visits/{}/status": (visit, {"status": "confirmed"}),
        "POST /visits/{}/cancel": (visit, {"reason": "x"}),
        "PUT /visits/{}/notes": (visit, {"notes": "x"}),
        "PUT /visits/{}/jobs/{}": ((treatment, job), None),
        "DELETE /visits/{}/jobs/{}": ((treatment, job), None),
        "GET /receipts/{}": (receipt + 1, None),
        "POST /payments/{}/void": (payment, {"reason": "x"}),
        "POST /followups/{}/close": (followup, {"status": "done"}),
        "POST /patients/{}/portal-link": (patient, {"replace": True}),
        "POST /change-requests/{}/accept": (request, {}),
        "POST /change-requests/{}/decline": (request, {}),
    }
    assert set(paths) == {f"{m} {same(p)}" for m, p, who in ROUTES if "{" in p and who not in ("patient", "admin")}
    before = sql("select count(*) as n from platform_audit_log")
    for route, (ids, body) in paths.items():
        method, path = route.split(" ")
        for one in ids if isinstance(ids, tuple) else (ids,):
            path = path.replace("{}", str(one), 1)
        if body == "file":
            answer = b.owner.post("/api/v1" + path, files={"file": ("x.pdf", b"%PDF-1.7")}, data={"kind": "photo"})
        else:
            answer = b.call(method, path, body)
        refused(answer, "not_found")
    assert sql("select count(*) as n from platform_audit_log") == before

    mine = b.patient()
    my_job = b.job(mine)
    book = b.visit_body(mine)
    for method, path, body in [  # ids inside the body or the query
        ("POST", "/chairs", {"branch_id": a.branch, "name": "x"}),
        ("PUT", f"/working-hours/{b.dentist_id}", {"branch_id": a.branch, "valid_from": MONDAY, "hours": []}),
        ("POST", "/time-off", times | {"branch_id": a.branch, "reason": "x"}),
        ("POST", "/time-off", times | {"dentist_id": a.dentist_id, "reason": "x"}),
        ("POST", "/time-off", times | {"chair_id": a.chair, "reason": "x"}),
        ("POST", "/jobs", {"patient_id": patient, "procedure_id": b.filling, "checkup_skip_reason": "x"}),
        ("POST", "/jobs", {"patient_id": mine, "procedure_id": a.filling, "checkup_skip_reason": "x"}),
        ("POST", "/jobs", {"patient_id": mine, "procedure_id": b.filling, "dentist_id": a.dentist_id, "checkup_skip_reason": "x"}),
        ("POST", "/jobs", {"patient_id": mine, "procedure_id": b.filling, "checkup_session_id": visit}),
        *[("POST", "/visits", book | wrong) for wrong in (
            {"branch_id": a.branch}, {"patient_id": patient}, {"dentist_id": a.dentist_id}, {"chair_id": a.chair},
            {"kind": "treatment", "job_ids": [job]})],
        *[("POST", "/schedule/check", {"branch_id": b.branch, "patient_id": mine, "dentist_id": b.dentist_id,
                                       "chair_id": b.chair} | times | wrong) for wrong in (
            {"branch_id": a.branch}, {"patient_id": patient}, {"dentist_id": a.dentist_id}, {"chair_id": a.chair})],
        ("POST", "/payments", {"branch_id": a.branch, "method": "cash", "lines": [{"job_id": my_job, "amount": 1}]}),
        ("POST", "/payments", {"branch_id": b.branch, "method": "cash", "lines": [{"job_id": job, "amount": 1}]}),
        ("POST", "/refunds", {"branch_id": b.branch, "job_id": job, "amount": 1, "method": "cash", "reason": "x"}),
        ("POST", "/expenses", {"branch_id": a.branch, "category": "lab", "amount": 1, "method": "cash", "spent_on": MONDAY}),
        ("POST", "/cash-closings", {"branch_id": a.branch, "day": MONDAY, "opening_cash": 0, "counted_cash": 0}),
        ("POST", "/followups", {"patient_id": patient, "due_on": MONDAY, "reason": "recall"}),
        ("POST", "/followups", {"patient_id": mine, "job_id": job, "due_on": MONDAY, "reason": "recall"}),
        ("GET", f"/chairs?branch_id={a.branch}", None),
        ("GET", f"/working-hours?dentist_id={a.dentist_id}", None),
        ("GET", f"/schedule/day?branch_id={a.branch}&day={MONDAY}", None),
        ("GET", f"/schedule/free-slots?branch_id={a.branch}&dentist_id={b.dentist_id}&day={MONDAY}&minutes=30", None),
        ("GET", f"/schedule/free-slots?branch_id={b.branch}&dentist_id={a.dentist_id}&day={MONDAY}&minutes=30", None),
        ("GET", f"/payments?branch_id={a.branch}&day={MONDAY}", None),
        ("GET", f"/expenses?branch_id={a.branch}&day={MONDAY}", None),
        ("GET", f"/reports/daily?branch_id={a.branch}&day={MONDAY}", None),
    ]:
        refused(b.owner.request(method, "/api/v1" + path, json=body), "not_found")


def test_lists_show_only_the_own_clinic(app, clinic):
    patient = clinic.patient("Secret Person", email="secret@example.com")
    clinic.pay((clinic.job(patient), 100))
    visit = clinic.book(patient)
    b = Clinic(app, "other")
    for method, path, who in ROUTES:
        if method == "GET" and "{" not in path and who not in ("patient", "admin"):
            answer = b.owner.get("/api/v1" + path, params={
                "branch_id": b.branch, "day": MONDAY, "from": "2020-01-01", "to": MONDAY, "q": "", "minutes": 30,
                "dentist_id": b.dentist_id, "table": "sched_sessions", "row_id": visit})
            assert answer.status_code == 200, answer.text
            assert not re.search("Secret", answer.text), path
    assert b.get("/audit", table="sched_sessions", row_id=visit) == []
