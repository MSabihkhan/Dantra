from concurrent.futures import ThreadPoolExecutor

import pytest

from tests.conftest import MONDAY, refused

VISIT = {"id", "branch_id", "patient_id", "patient", "phone", "medical_alerts", "dentist_id", "dentist", "chair_id",
         "chair", "kind", "complaint", "starts_at", "ends_at", "status", "jobs", "override_reason", "cancel_reason", "notes"}


def test_book_and_see_it_on_the_day(clinic):
    patient = clinic.patient()
    job = clinic.job(patient, tooth="36")
    visit = clinic.post("/visits", clinic.desk, **clinic.visit_body(
        patient, kind="treatment", complaint=None, job_ids=[job, job]))
    assert set(visit) == VISIT
    assert visit["jobs"] == [{"id": job, "procedure": "Filling", "tooth": "36"}]
    assert clinic.get("/schedule/day", branch_id=clinic.branch, day=MONDAY) == [visit] == [clinic.get(f"/visits/{visit['id']}")]
    assert clinic.get("/schedule/day", branch_id=clinic.branch, day="2027-01-05") == []


def test_every_clash_has_its_code_and_is_counted(clinic):
    ali, sara = clinic.patient(), clinic.patient("Sara")
    clinic.book(ali)
    clinic.post("/time-off", branch_id=clinic.branch, starts_at=f"{MONDAY} 18:00", ends_at=f"{MONDAY} 19:00", reason="Power")
    clash = lambda code, patient=sara, **change: refused(
        clinic.call("POST", "/visits", clinic.visit_body(patient, **change), clinic.desk), code)
    clash("chair_clash", dentist_id=clinic.owner_id)
    clash("dentist_clash", chair_id=clinic.chair2)
    clash("patient_clash", ali, chair_id=clinic.chair2, dentist_id=clinic.owner_id)
    clash("outside_hours", start="08:00", end="08:30")
    clash("outside_hours", start="19:45", end="20:15")
    clash("time_off", start="18:30", end="19:30")
    clash("not_a_dentist", start="15:00", end="15:30", dentist_id=clinic.desk_id)
    clash("checkup_needed", start="15:00", end="15:30", kind="treatment")
    done = clinic.job(sara)
    clinic.job(sara)
    clinic.call("POST", f"/jobs/{done}/complete")
    clash("job_not_open", start="15:00", end="15:30", kind="treatment", job_ids=[done])
    clash("checkup_has_no_jobs", start="15:00", end="15:30", job_ids=[clinic.job(sara)])
    report = clinic.get("/reports/pilot", **{"from": "2020-01-01", "to": "2099-01-01"})
    assert {r["code"]: r["count"] for r in report.pop("refusals")} == {
        "chair_clash": 1, "dentist_clash": 1, "patient_clash": 1, "outside_hours": 2, "time_off": 1, "not_a_dentist": 1,
        "checkup_needed": 1, "job_not_open": 1, "checkup_has_no_jobs": 1}
    assert report == {"visits": 1, "completed": 0, "no_shows": 0, "cancelled": 0, "overrides": 0}


def test_override_only_helps_with_dentist_and_hours(clinic):
    ali, sara = clinic.patient(), clinic.patient("Sara")
    clinic.book(ali)
    book = lambda patient, **change: clinic.call("POST", "/visits", clinic.visit_body(patient, **change), clinic.desk)
    refused(book(sara, chair_id=clinic.chair2), "dentist_clash")
    refused(book(sara, chair_id=clinic.chair2, override_reason="  "), "invalid")
    answer = book(sara, chair_id=clinic.chair2, override_reason="Emergency")
    assert answer.status_code == 201 and answer.json()["override_reason"] == "Emergency"
    refused(book(clinic.patient("Third"), override_reason="Emergency"), "chair_clash")
    assert book(clinic.patient("Early"), start="08:00", end="08:30", override_reason="Early").status_code == 201
    assert clinic.get("/reports/pilot", **{"from": MONDAY, "to": MONDAY})["overrides"] == 2


def test_bad_bookings(clinic):
    patient = clinic.patient()
    other_branch = clinic.post("/branches", name="Two")["id"]
    far_chair = clinic.post("/chairs", branch_id=other_branch, name="Far")["id"]
    for field, change in {
        "ends_at": {"ends_at": f"{MONDAY} 10:00"}, "starts_at": {"starts_at": "2027-01-04T11:00"},
        "chair_id": {"chair_id": far_chair}, "source": {"source": "whatsapp"}, "status": {"status": "completed"},
    }.items():
        fields = refused(clinic.call("POST", "/visits", clinic.visit_body(patient) | change), "invalid")["fields"]
        assert field in fields, field
    refused(clinic.call("POST", "/visits", clinic.visit_body(patient, complaint=None)), "invalid")
    clinic.job(patient)
    treatment = clinic.visit_body(patient, kind="treatment", complaint=None)
    assert "job_ids" in refused(clinic.call("POST", "/visits", treatment), "invalid")["fields"]
    foreign = treatment | {"job_ids": [clinic.job(clinic.patient("Sara"))]}
    assert "job_ids" in refused(clinic.call("POST", "/visits", foreign), "invalid")["fields"]
    clinic.call("PATCH", f"/chairs/{clinic.chair2}", {"active": False})
    refused(clinic.call("POST", "/visits", clinic.visit_body(patient, chair_id=clinic.chair2)), "invalid")
    assert clinic.get("/schedule/day", branch_id=clinic.branch, day=MONDAY) == [], "nothing half-saved"


def test_checkup_comes_first(clinic, sql):
    patient = clinic.patient()
    checkup = clinic.book(patient)
    job = lambda **more: clinic.call("POST", "/jobs", {"patient_id": patient, "procedure_id": clinic.filling, **more}, clinic.desk)
    refused(job(), "invalid")
    refused(job(checkup_session_id=checkup, checkup_skip_reason="x"), "invalid")
    refused(job(checkup_session_id=checkup), "checkup_needed")
    for status in ("arrived", "completed"):
        clinic.call("PATCH", f"/visits/{checkup}/status", {"status": status})
    waiting = clinic.get("/checkups/to-assign", **{"from": MONDAY})
    assert [w["id"] for w in waiting] == [checkup]
    assert set(waiting[0]) == {"id", "patient_id", "full_name", "complaint", "notes", "dentist", "starts_at"}
    answer = job(checkup_session_id=checkup, dentist_id=clinic.dentist_id)
    assert answer.status_code == 201
    assert set(answer.json()) == {"id", "procedure", "tooth", "dentist_id", "dentist", "status", "planned_sessions", "sessions_done",
                                  "agreed_price", "discount", "balance", "minutes"}
    assert clinic.get("/checkups/to-assign", **{"from": MONDAY}) == []
    other = clinic.call("POST", "/jobs", {"patient_id": clinic.patient("Sara"), "procedure_id": clinic.filling,
                                          "checkup_session_id": checkup})
    refused(other, "not_found")


def test_moving(clinic):
    ali, sara = clinic.patient(), clinic.patient("Sara")
    first, second = clinic.book(ali), clinic.book(sara, "12:00", "12:30")
    move = lambda start, end, **change: clinic.call("PATCH", f"/visits/{second}/time", {
        "starts_at": f"{MONDAY} {start}", "ends_at": f"{MONDAY} {end}", "dentist_id": clinic.dentist_id,
        "chair_id": clinic.chair, **change}, clinic.desk)
    refused(move("11:15", "11:45"), "chair_clash")
    refused(move("11:15", "11:45", chair_id=clinic.chair2), "dentist_clash")
    assert move("11:15", "11:45", chair_id=clinic.chair2, override_reason="Emergency").json()["override_reason"]
    clinic.call("PATCH", f"/visits/{second}/status", {"status": "confirmed"})
    moved = move("16:00", "16:30").json()
    assert (moved["status"], moved["starts_at"], moved["override_reason"]) == ("booked", f"{MONDAY} 16:00", None)
    clinic.call("PATCH", f"/visits/{second}/status", {"status": "arrived"})
    refused(move("17:00", "17:30"), "bad_status")
    assert {r["code"] for r in clinic.get("/reports/pilot", **{"from": "2020-01-01", "to": "2099-01-01"})["refusals"]} == {
        "chair_clash", "dentist_clash", "bad_status"}
    assert first


def test_status_flow(clinic):
    visit = clinic.book(clinic.patient())
    to = lambda status: clinic.call("PATCH", f"/visits/{visit}/status", {"status": status}, clinic.desk)
    refused(to("completed"), "bad_status")
    refused(to("cancelled"), "invalid")
    for status in ("confirmed", "no_show", "arrived", "completed", "completed"):
        assert to(status).json()["status"] == status
    refused(to("arrived"), "bad_status")
    refused(clinic.call("POST", f"/visits/{visit}/cancel", {"reason": "x"}), "bad_status")
    other = clinic.book(clinic.patient(), "15:00", "15:30")
    assert clinic.call("POST", f"/visits/{other}/cancel", {"reason": "Ill"}).json()["cancel_reason"] == "Ill"
    refused(clinic.call("POST", f"/visits/{other}/cancel", {"reason": "Again"}), "bad_status")
    assert clinic.get(f"/visits/{other}")["cancel_reason"] == "Ill"


def test_treatments_of_a_visit(clinic):
    patient = clinic.patient()
    one, two = clinic.job(patient), clinic.job(patient, clinic.scaling)
    visit = clinic.book(patient, kind="treatment", complaint=None, job_ids=[one])
    path = lambda job: f"/visits/{visit}/jobs/{job}"
    for _ in range(2):
        assert len(clinic.call("PUT", path(two)).json()["jobs"]) == 2
    refused(clinic.call("PUT", path(clinic.job(clinic.patient("Sara")))), "invalid")
    assert [j["id"] for j in clinic.call("DELETE", path(one)).json()["jobs"]] == [two]
    refused(clinic.call("DELETE", path(one)), "not_found")
    refused(clinic.call("DELETE", path(two)), "invalid")
    assert len(clinic.get(f"/visits/{visit}")["jobs"]) == 1
    refused(clinic.call("PUT", f"/visits/{clinic.book(patient, '15:00', '15:30')}/jobs/{one}"), "checkup_has_no_jobs")
    for status in ("arrived", "completed"):
        clinic.call("PATCH", f"/visits/{visit}/status", {"status": status})
    assert [j["sessions_done"] for j in clinic.get(f"/patients/{patient}/jobs")] == [0, 1]
    refused(clinic.call("POST", f"/jobs/{one}/cancel", who=clinic.desk), "forbidden")
    assert clinic.call("POST", f"/jobs/{one}/cancel", who=clinic.dentist).json()["status"] == "cancelled"
    refused(clinic.call("POST", f"/jobs/{one}/complete"), "job_not_open")


def test_free_slots(clinic, clock):
    slots = lambda **q: clinic.get("/schedule/free-slots", **({"branch_id": clinic.branch, "dentist_id": clinic.dentist_id,
                                                               "day": MONDAY, "minutes": 30} | q))
    assert slots(limit=1) == [{"starts_at": f"{MONDAY} 10:00", "ends_at": f"{MONDAY} 10:30", "chair_id": clinic.chair}]
    clinic.book(clinic.patient(), "10:00", "11:00")
    assert slots()[0]["starts_at"].endswith("11:00")
    clock.set(f"{MONDAY} 13:07")
    assert slots()[0]["starts_at"].endswith("13:15"), "never in the past"
    assert slots(day="2027-01-01") == [] and slots(days=30, limit=100)
    refused(clinic.call("GET", "/schedule/free-slots", branch_id=clinic.branch, dentist_id=clinic.dentist_id, day=MONDAY,
                        minutes=30, days=31), "invalid")
    refused(clinic.call("GET", "/schedule/free-slots", branch_id=clinic.branch, dentist_id=clinic.desk_id, day=MONDAY,
                        minutes=30), "not_a_dentist")


def test_check_lists_every_problem(clinic):
    patient = clinic.patient()
    visit = clinic.book(patient)
    clinic.post("/time-off", chair_id=clinic.chair, starts_at=f"{MONDAY} 11:00", ends_at=f"{MONDAY} 12:00", reason="Repair")
    ask = {k: v for k, v in clinic.visit_body(patient).items() if k not in ("kind", "complaint", "source")}
    found = clinic.post("/schedule/check", **ask)
    assert {f["problem"] for f in found} == {"dentist_busy", "chair_busy", "patient_busy", "time_off"}
    assert all(set(f) == {"problem", "visit_id", "starts_at", "ends_at"} for f in found)
    assert {f["visit_id"] for f in found} == {visit, None}
    assert [f["problem"] for f in clinic.post("/schedule/check", **ask, ignore_visit_id=visit)] == ["time_off"]


def test_reminders_and_unmarked(clinic, clock):
    visit = clinic.book(clinic.patient())
    assert [set(r) for r in clinic.get("/visits/reminders", day=MONDAY)] == [{"id", "starts_at", "full_name", "phone"}]
    assert clinic.get("/visits/unmarked") == []
    clock.set(f"{MONDAY} 12:00")
    assert [r["id"] for r in clinic.get("/visits/unmarked")] == [visit]


@pytest.mark.parametrize("attempt", range(3))
def test_two_receptionists_book_the_same_slot(clinic, attempt):
    bodies = [clinic.visit_body(clinic.patient(f"Patient {n}")) for n in range(8)]
    with ThreadPoolExecutor(8) as pool:
        answers = list(pool.map(lambda body: clinic.call("POST", "/visits", body, clinic.desk), bodies))
    assert sorted(a.status_code for a in answers) == [201] + [409] * 7
    assert len(clinic.get("/schedule/day", branch_id=clinic.branch, day=MONDAY)) == 1
