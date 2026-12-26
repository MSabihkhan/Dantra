"""Runs every query and clash rule against a fresh in-memory database.   python db/test.py"""
import json
import sqlite3
from datetime import datetime, timedelta, timezone

from db import build, queries

con = build(":memory:")
SQL = queries()
used = set()


def q(name, /, **params):
    used.add(name)
    cur = con.execute(SQL[name][1], params)
    cols = [c[0] for c in cur.description] if cur.description else []
    return [dict(zip(cols, row)) for row in cur.fetchall()]


def one(name, /, **params):
    return q(name, **params)[0]


def ok(cond, label):
    assert cond, label
    print("  ok ", label)


def fails(fn, expected, label):
    try:
        fn()
    except sqlite3.Error as e:
        ok(expected in str(e), f"rejected: {label}")
    else:
        raise AssertionError("allowed: " + label)


def at(time, day="2027-01-04"):  # 2027-01-04 is a Monday
    return f"{day} {time}"


C = one("create_clinic", name="Test Dental")["id"]
B = one("create_branch", clinic=C, name="Johar Town", address=None, phone=None)["id"]
staff = lambda n, r, t: one("create_staff", clinic=C, name=n, phone=None, email=None, role=r, takes_patients=t)["id"]
desk, d1, d2 = staff("Reception", "receptionist", 0), staff("Dr A", "owner", 1), staff("Dr B", "dentist", 1)
q("set_actor", user=desk, actor="staff")
chair = lambda n: one("create_chair", clinic=C, branch=B, name=n)["id"]
ch1, ch2 = chair("Chair 1"), chair("Chair 2")
proc = lambda n, p, s, f: one("create_procedure", clinic=C, name=n, price=p, sessions=s,
                              minutes=30, follow_up_days=f, active=1)["id"]
rct, scale = proc("Root canal", 15000, 3, 180), proc("Scaling", 4000, 1, None)


def hours(dentist, start, end, valid_from):
    q("add_working_hours", clinic=C, branch=B, dentist=dentist, weekday=1,
      from_time=start, to_time=end, valid_from=valid_from)


hours(d1, "10:00", "20:00", "2026-01-01")
hours(d2, "10:00", "20:00", "2026-01-01")
ok(len(q("list_procedures", clinic=C, include_inactive=0)) == 2, "price list")
q("update_procedure", clinic=C, procedure=scale, name="Scaling", price=4000, sessions=1, minutes=30,
  follow_up_days=None, active=0)
ok(len(q("list_procedures", clinic=C, include_inactive=0)) == 1, "retired procedure leaves the list")
q("update_procedure", clinic=C, procedure=scale, name="Scaling", price=4000, sessions=1, minutes=30,
  follow_up_days=None, active=1)
ok(one("get_procedure", clinic=C, procedure=scale)["active"] == 1, "and can come back")
q("update_branch", clinic=C, branch=B, name="Johar Town", address="Main Boulevard", phone=None)
ok(one("get_branch", clinic=C, branch=B) == q("list_branches", clinic=C)[0], "branches")
q("update_chair", clinic=C, chair=ch2, name="Chair 2", active=1)
ok(one("get_chair", clinic=C, chair=ch2) in q("list_chairs", clinic=C, branch=B), "chairs")
q("update_staff", clinic=C, staff=desk, full_name="Reception", phone="+923001112233", email=None, role="receptionist",
  takes_patients=0, active=1)
ok(one("get_staff", clinic=C, staff=desk) in q("list_staff", clinic=C), "staff")
ok(one("active_owners", clinic=C)["owners"] == 1, "active owners are counted")
plan = lambda: [r for r in q("list_clinics") if r["id"] == C][0]
q("add_signup", clinic=C, email="a@example.com")
ok((plan()["owner"], plan()["email"]) == ("Dr A", "a@example.com"), "a clinic's owner and contact email")
ok(plan()["tier"] == "pilot" and plan()["paid_until"] is None and len(plan()["public_id"]) == 32,
   "a new clinic is on the pilot plan with no end date")
ok(one("clinic_name", clinic=C)["name"] == "Test Dental", "clinic name")
q("set_subscription", clinic=C, tier="basic", paid_until="2027-12-31", grace_days=5, limits='{"chairs":3}')
ok(plan()["tier"] == "basic", "plan can be changed")

print("patients and jobs")


def patient(name, phone, alerts, consent):
    no = one("next_number", clinic=C, counter="patient")["last_no"]
    return one("create_patient", clinic=C, patient_no=no, name=name, phone=phone, gender=None,
               date_of_birth=None, address=None, email=None, alerts=alerts, consent=consent)


p1 = patient("Ali Raza", "+923001234567", "Penicillin allergy", 1)
p2 = patient("Sara Raza", "+923001234567", None, 0)
ok((p1["patient_no"], p2["patient_no"]) == (1, 2), "file numbers count up; family can share a phone")
p1, p2 = p1["id"], p2["id"]
ok(len(q("search_patients", clinic=C, text="1234567", phone="1234567")) == 2, "search by phone")
ok(len(q("search_patients", clinic=C, text="raza", phone=None)) == 2, "search by second name")
ok(q("search_patients", clinic=C, text="2", phone=None)[0]["id"] == p2, "search by file number")
q("update_patient", clinic=C, patient=p2, name="Sara Raza", phone="+923007654321", email="sara@example.com", gender="female",
  date_of_birth="1990-05-01", address="Lahore", alerts=None, consent=0)
ok(one("get_patient", clinic=C, patient=p2)["address"] == "Lahore", "edit a patient")
f1 = one("add_patient_file", clinic=C, patient=p1, kind="xray", storage_key="p1/opg.jpg", note="OPG", staff=desk)["id"]
ok(q("list_patient_files", clinic=C, patient=p1)[0]["id"] == one("get_file", clinic=C, file=f1)["id"], "files")
q("add_tooth_finding", clinic=C, patient=p1, tooth="36", surface="O", condition="caries", note=None, staff=d1)


print("checkup first")


def job(pt, procedure, tooth, dentist, discount=0, checkup=None, skip=None):
    return one("create_job", clinic=C, patient=pt, procedure=procedure, tooth=tooth, dentist=dentist,
               discount=discount, checkup=checkup, skip_reason=skip)["id"]


def visit(pt, kind, dentist, ch, start, end, complaint=None, override=None):
    return one("book_session", clinic=C, branch=B, patient=pt, dentist=dentist, chair=ch, kind=kind,
               complaint=complaint, start=start, end=end, source="phone", override_reason=override,
               staff=desk)["id"]


def status(session, value):
    return q("set_session_status", clinic=C, session=session, status=value)


DAY0 = "2026-12-28"  # the Monday before
fails(lambda: visit(p1, "treatment", d1, ch1, at("10:00", DAY0), at("10:30", DAY0)), "checkup_needed",
      "treatment visit for a patient never checked")
fails(lambda: visit(p1, "checkup", d1, ch1, at("10:00", DAY0), at("10:30", DAY0)), "CHECK",
      "checkup without a complaint")
fails(lambda: job(p1, rct, "36", d1), "checkup_needed", "treatment with no checkup and no reason")
c1 = visit(p1, "checkup", d1, ch1, at("10:00", DAY0), at("10:30", DAY0), "Pain on the lower left")
c2 = visit(p2, "checkup", d2, ch2, at("10:00", DAY0), at("10:30", DAY0), "Yellow teeth")
fails(lambda: job(p1, rct, "36", d1, checkup=c1), "checkup_needed", "treatment before the checkup is finished")
for c in (c1, c2):
    status(c, "arrived")
    status(c, "completed")
to_assign = lambda: [r["id"] for r in q("checkups_to_assign", clinic=C, day=DAY0)]
ok(to_assign() == [c1, c2], "desk sees finished checkups waiting for treatment")
fails(lambda: job(p2, rct, "36", d1, checkup=c1), "FOREIGN KEY", "using another patient's checkup")
fails(lambda: job(p1, rct, "36", d1, checkup=c1, skip="x"), "CHECK", "checkup and skip reason together")
fails(lambda: job(p1, rct, "36", d1, skip=" "), "CHECK", "blank skip reason")
j1 = job(p1, rct, "36", d1, 1000, checkup=c1)
j2, j3 = job(p1, scale, None, d1, checkup=c1), job(p2, scale, None, d2, checkup=c2)
ok(to_assign() == [], "one checkup can lead to several treatments")
p3 = patient("Old File", "+923009999999", None, 1)["id"]
j4 = job(p3, rct, "11", d1, skip="Started on paper before this system")
ok("paper" in q("record_history", clinic=C, table="clinical_jobs", row=j4)[0]["new_row"],
   "skipping the checkup needs a reason, and is logged")
fails(lambda: con.execute("update clinical_jobs set checkup_skip_reason = 'y' where id = ?", (j4,)),
      "cannot be changed", "changing why a checkup was skipped")
fails(lambda: q("add_visit_jobs", clinic=C, session=c1, jobs=json.dumps([j1])), "checkup_has_no_jobs",
      "treatment on a checkup visit")
fails(lambda: con.execute("update sched_sessions set kind = 'treatment' where id = ?", (c1,)),
      "cannot become", "turning a checkup into a treatment visit")
ok(q("dental_chart", clinic=C, patient=p1)[0]["condition"] == "caries", "dental chart")

print("scheduling and clashes")


def add_jobs(session, *jobs):
    return q("add_visit_jobs", clinic=C, session=session, jobs=json.dumps(jobs))


def book(j, dentist, ch, start, end, override=None):
    patient_of_job = con.execute("select patient_id from clinical_jobs where id = ?", (j,)).fetchone()[0]
    con.execute("begin immediate")
    try:
        session = visit(patient_of_job, "treatment", dentist, ch, start, end, override=override)
        add_jobs(session, j)
    except sqlite3.Error:
        con.execute("rollback")
        raise
    con.execute("commit")
    return session


def move(session, start, end, dentist, ch, override=None):
    return q("reschedule_session", clinic=C, session=session, start=start, end=end,
             dentist=dentist, chair=ch, override_reason=override)


s1 = book(j1, d1, ch1, at("11:00"), at("11:30"))
fails(lambda: book(j3, d1, ch2, at("11:15"), at("11:45")), "dentist_clash", "dentist double-booked")
fails(lambda: book(j3, d2, ch1, at("11:15"), at("11:45")), "chair_clash", "chair double-booked")
fails(lambda: book(j2, d2, ch2, at("11:15"), at("11:45")), "patient_clash", "patient in two places")
fails(lambda: book(j3, d2, ch2, at("09:00"), at("09:30")), "outside_hours", "before opening")
fails(lambda: book(j3, desk, ch2, at("12:00"), at("12:30")), "not_a_dentist", "receptionist as dentist")
fails(lambda: book(j3, d2, ch2, "2027-01-04T12:00", at("12:30")), "CHECK", "badly formatted time")
s2 = book(j3, d1, ch1, at("11:30"), at("12:00"))
ok(s2, "back-to-back visits are allowed")
found = {r["problem"] for r in q("find_conflicts", clinic=C, branch=B, dentist=d1, chair=ch1,
                                  patient=p1, start=at("11:00"), end=at("11:30"), ignore_session=None)}
ok(found == {"dentist_busy", "chair_busy", "patient_busy"}, "find_conflicts lists all three")


def free(dentist, day, days, limit, now="2026-01-01 00:00", step=15, patient=None, ignore=None):
    return q("free_slots", clinic=C, branch=B, dentist=dentist, day=day, days=days,
             minutes=30, now=now, limit=limit, step=step, patient=patient, ignore_session=ignore)


slots = free(d1, "2027-01-04", 0, 100)
ok(slots and not any(s["slot_start"] < at("12:00") and s["slot_end"] > at("11:00") for s in slots),
   "free_slots skips busy time")
ok(slots[-1]["slot_end"] == at("20:00"), "last slot ends exactly at closing")
ok(free(d1, "2027-01-04", 0, 1, now=at("16:10"))[0]["slot_start"] == at("16:15"), "free_slots skips the past")
ok(free(d1, "2027-01-05", 14, 1)[0]["slot_start"] == at("10:00", "2027-01-11"),
   "next opening is found on a later day")
fails(lambda: book(j2, d1, ch2, at("11:00"), at("11:15"), "Emergency"), "patient_clash",
      "override cannot put one patient in two places")
s4 = book(j3, d1, ch2, at("11:00"), at("11:15"), "Emergency pain")
ok(s4, "emergency override double-books the dentist, with a reason")
fails(lambda: move(s4, at("11:05"), at("11:20"), d1, ch2), "dentist_clash",
      "moving an override visit onto a busy dentist without a new reason")

status(s1, "confirmed")
fails(lambda: move(s1, at("11:30"), at("12:00"), d1, ch1), "_clash", "moving onto a taken slot")
ok(move(s1, at("14:00"), at("14:30"), d1, ch1)[0]["status"] == "booked", "reschedule resets confirmation")
q("cancel_session", clinic=C, session=s2, reason="patient asked")
s5 = book(j3, d1, ch1, at("11:30"), at("12:00"))
ok(s5, "cancelled slot is free again")
status(s5, "no_show")
fails(lambda: status(s5, "completed"), "bad_status", "no_show cannot jump to completed")
s7 = book(j3, d1, ch1, at("11:30"), at("12:00"))
fails(lambda: status(s5, "arrived"), "_clash", "late no-show whose slot was given away")
q("cancel_session", clinic=C, session=s7, reason="test")
status(s5, "arrived")
ok(True, "late no-show can arrive if the slot is still free")
print("several treatments in one visit")
ok(one("visit_length", clinic=C, jobs=json.dumps([j1, j2]))["minutes"] == 60, "visit length adds up")
add_jobs(s1, j2)
done = lambda: [r["sessions_done"] for r in q("job_progress", clinic=C, patient=p1)]
fails(lambda: add_jobs(s1, j2), "UNIQUE", "same treatment twice in one visit")
fails(lambda: add_jobs(s1, j3), "FOREIGN KEY", "another patient's treatment")
fails(lambda: con.execute("update sched_sessions set patient_id = ? where id = ?", (p2, s1)),
      "FOREIGN KEY", "changing the patient of a visit with treatments")
status(s1, "arrived")
q("save_visit_notes", clinic=C, session=s1, notes="Access opened")
status(s1, "completed")
fails(lambda: con.execute("update sched_sessions set starts_at = ? where id = ?", (at("15:00"), s1)),
      "only a booked", "moving a completed visit")
ok(done() == [1, 1], "one visit counts for both treatments")
q("remove_visit_job", clinic=C, session=s1, job=j2)
ok(done() == [1, 0], "removing a treatment updates progress")
add_jobs(s1, j2)
calendar = q("day_calendar", clinic=C, branch=B, day="2027-01-04")
row = [r for r in calendar if r["id"] == s1]
ok(len(row) == 1 and "Root canal 36" in row[0]["treatments"] and "Scaling" in row[0]["treatments"],
   "calendar shows one row listing both treatments")
s8 = book(j2, d2, ch2, at("16:00"), at("16:30"))
ok(len(q("reminder_list", clinic=C, day="2027-01-04")) == 1, "reminders: booked and consented only")
ok(len(q("unmarked_visits", clinic=C, now=at("23:00"))) >= 1, "unmarked visits")
q("patient_history", clinic=C, patient=p1)
ok(q("patient_visit_list", clinic=C, patient=p1)[-1]["complaint"] == "Pain on the lower left", "visit list, newest first")
ok([j["id"] for j in json.loads(one("get_visit", clinic=C, session=s1)["jobs"])] == [j1, j2], "one visit with its treatments")
q("add_refusal", clinic=C, code="chair_clash")
ok(q("pilot_refusals", clinic=C, from_day="2020-01-01", to_day="2099-01-01") == [{"code": "chair_clash", "count": 1}],
   "refused bookings are counted")
ok(one("pilot_visits", clinic=C, from_day="2027-01-04", to_day="2027-01-04")["overrides"] >= 1, "pilot numbers")

off = one("add_time_off", clinic=C, branch=B, dentist=d2, chair=None, start=at("15:00"),
          end=at("20:00"), reason="Sick")["id"]
ok(q("visits_hit_by_time_off", clinic=C, time_off=off)[0]["id"] == s8, "leave lists visits to move")
fails(lambda: book(j3, d2, ch2, at("17:00"), at("17:30")), "time_off", "booking during leave")

ok(len(q("list_time_off", clinic=C, day="2027-01-04")) == 1, "leave is listed")
extra = one("add_time_off", clinic=C, branch=B, dentist=None, chair=ch1, start=at("15:00", "2027-03-01"),
            end=at("20:00", "2027-03-01"), reason="Repair")["id"]
ok(q("delete_time_off", clinic=C, time_off=extra), "leave can be cancelled")

hours(d2, "12:00", "13:00", "2027-02-01")
q("end_working_hours", clinic=C, branch=B, dentist=d2, last_day="2027-01-31")
q("delete_working_hours", clinic=C, branch=B, dentist=d2, valid_from="2027-02-01")
ok([(h["valid_to"]) for h in q("list_working_hours", clinic=C, dentist=d2, today="2027-01-01")] == ["2027-01-31"],
   "replacing a timetable ends old rows and drops future ones")
hours(d2, "21:00", "01:00", "2027-02-01")  # Ramadan-style shift past midnight
ok(book(j3, d2, ch2, at("00:15", "2027-02-09"), at("00:45", "2027-02-09")),
   "after-midnight visit in a shift that started the evening before")

print("patient change requests")


def ask(session, pt, kind="move", wanted=None):
    return q("request_change", clinic=C, session=session, patient=pt, kind=kind, wanted_start=wanted,
             message=None)


def answer(request, value):
    return q("answer_request", clinic=C, request=request, status=value, reply=None, staff=desk)


s9 = book(j4, d1, ch1, at("10:00"), at("10:30"))
mine = lambda: [r for r in q("patient_visits", clinic=C, patient=p3) if r["id"] == s9][0]
ok(ask(s9, p1) == [], "a patient cannot touch someone else's visit")
starts = lambda **who: [s["slot_start"] for s in free(d1, "2027-01-04", 0, 100, step=30, **who)]
ok(at("10:00") not in starts() and at("10:00") in starts(patient=p3, ignore=s9),
   "a visit does not block itself when it is being moved")
ok(at("16:00") in starts() and at("16:00") not in starts(patient=p1, ignore=s1),
   "a patient is not offered a time when they are with another dentist")
r1 = ask(s9, p3, wanted=at("14:15"))[0]["id"]  # s1 has 14:00-14:30
ok(one("get_request", clinic=C, request=r1)["status"] == "pending", "one request")
ok((mine()["starts_at"], mine()["request"]) == (at("10:00"), "move"), "asking does not move the visit")
fails(lambda: ask(s9, p3), "UNIQUE", "two waiting requests for one visit")
ok([r["id"] for r in q("open_requests", clinic=C)] == [r1], "staff see the request")
fails(lambda: move(s9, at("14:15"), at("14:45"), d1, ch1), "_clash", "accepting a time that is taken")
move(s9, at("18:00"), at("18:30"), d1, ch1)
answer(r1, "accepted")
ok((mine()["starts_at"], mine()["request"]) == (at("18:00"), None), "accepted: moved, request closed")
fails(lambda: answer(r1, "declined"), "already_answered", "answering twice")
r2 = ask(s9, p3, "cancel")[0]["id"]
q("withdraw_request", clinic=C, request=r2, patient=p3)
ok(mine()["request"] is None, "patient can withdraw")
ask(s9, p3, "cancel")
ok(q("close_visit_requests", clinic=C, session=s9, patient=p3) and mine()["request"] is None,
   "changing the visit alone closes the request")
fails(lambda: ask(s1, p1), "visit_not_changeable", "request on a finished visit")

print("patient portal")
ok(one("get_portal_settings", clinic=C) == {"portal_enabled": 1, "move_mode": "self", "cancel_mode": "self",
                                            "change_cutoff_hours": 24, "reminder_hours": 24}, "default settings")
settings = {"portal_enabled": 1, "move_mode": "request", "cancel_mode": "off", "change_cutoff_hours": 48,
            "reminder_hours": 72}
q("save_portal_settings", clinic=C, **settings)
ok(one("get_portal_settings", clinic=C) == settings, "settings are saved")
ok(q("record_history", clinic=C, table="portal_settings", row=C), "and logged")
version = lambda: one("get_link_version", clinic=C, patient=p3)["version"]
ok(version() == 1 and q("link_owner", patient=p3, version=1) == [{"clinic_id": C}], "a first link needs no row")
q("create_portal_session", clinic=C, patient=p3, version=1, token_hash="p", expires_at="2027-01-04 11:00:00")
opened = lambda now="2027-01-04 10:00:00": q("portal_session_user", token_hash="p", now=now)
ok(opened()[0]["patient_id"] == p3 and not opened("2027-01-04 11:00:00"), "an opened link expires")
ok(one("replace_link", clinic=C, patient=p3)["version"] == 2 == version() and not opened(), "replacing stops the old one")
ok(one("replace_link", clinic=C, patient=p3)["version"] == 3, "and again")
ok(not q("link_owner", patient=p3, version=2), "an old link has no owner")

print("billing")
today = datetime.now(timezone(timedelta(hours=5))).strftime("%Y-%m-%d")


def receipt_no():
    return one("next_number", clinic=C, counter="receipt")["last_no"]


def pay(lines):
    return q("take_payment", clinic=C, branch=B, receipt_no=receipt_no(), method="cash",
             staff=desk, reference=None, paid_at=today + " 12:00:00", lines=json.dumps(lines))


rec = pay([{"job": j1, "amount": 5000}, {"job": j2, "amount": 4000}])
q("remember_key", clinic=C, request_key="k1", receipt_no=rec[0]["receipt_no"])
ok(one("receipt_for_key", clinic=C, request_key="k1")["receipt_no"] == rec[0]["receipt_no"], "a repeated request is recognised")
ok(len(rec) == 2 and rec[0]["receipt_no"] == rec[1]["receipt_no"], "one receipt across two jobs")
q("receipt", clinic=C, receipt_no=rec[0]["receipt_no"])
bad = pay([{"job": j1, "amount": 999}])[0]["id"]
q("void_payment", clinic=C, payment=bad, staff=d1, reason="typed twice")
fails(lambda: con.execute("delete from bill_payments where id = ?", (bad,)), "deleted", "deleting a payment")
fails(lambda: con.execute("update bill_payments set amount = 1 where id = ?", (rec[0]["id"],)),
      "edited", "editing a payment")
q("refund", clinic=C, branch=B, job=j1, receipt_no=receipt_no(), amount=500, method="cash",
  reason="overcharged", staff=d1, paid_at=today + " 12:30:00")
ok(one("get_payment", clinic=C, payment=bad)["voided"] == 1, "a voided payment is still there")
ok(len(q("day_payments", clinic=C, branch=B, day=today)) == len(q("patient_payments", clinic=C, patient=p1)) == 4,
   "payment lists show voids and refunds")
st = q("patient_statement", clinic=C, patient=p1)
ok((st[0]["balance"], st[1]["balance"]) == (9500, 0), "balance = 15000 - 1000 - 5000 + 500")
ok({r["id"]: r["owed"] for r in q("outstanding_dues", clinic=C)}[p1] == 9500, "dues list")
q("add_expense", clinic=C, branch=B, category="lab", description="Crown", amount=2000,
  method="cash", day=today, staff=desk)
q("daily_summary", clinic=C, branch=B, day=today)
q("daily_visits", clinic=C, branch=B, day="2027-01-04")
ok(q("day_expenses", clinic=C, branch=B, day=today)[0]["amount"] == 2000, "expenses of a day")
close = one("close_cash_day", clinic=C, branch=B, day=today, opening=1000, counted=7500, note=None, staff=desk)
ok((close["expected_cash"], close["difference"]) == (7500, 0), "cash close: 1000 + 9000 - 500 - 2000")
ok(one("get_closing", clinic=C, branch=B, day=today) == close, "a closed day can be looked up")
q("monthly_profit", clinic=C)
q("set_discount", clinic=C, job=j3, discount=500)
ok(one("get_job", clinic=C, job=j3)["balance"] == 3500, "discount lowers the balance")
j5 = job(p3, scale, None, d1, skip="Started on paper before this system")
ok(q("cancel_job", clinic=C, job=j5) and not q("cancel_job", clinic=C, job=j5), "a treatment is cancelled once")

print("follow-ups, audit, events")
q("complete_job", clinic=C, job=j1)
fails(lambda: add_jobs(s8, j1), "job_not_open", "adding a finished treatment to a visit")
ok(len(q("due_followups", clinic=C, today="2028-01-01")) == 1, "finishing a job queues a follow-up")
ok(len(q("create_dues_followups", clinic=C, due_on=today)) == 1, "dues follow-up")
ok(len(q("create_dues_followups", clinic=C, due_on=today)) == 0, "not queued twice")
f = q("due_followups", clinic=C, today="2028-01-01")[0]["id"]
ok(one("get_followup", clinic=C, followup=f)["status"] == "pending", "follow-up waiting")
q("close_followup", clinic=C, followup=f, status="done", outcome="Will pay Friday", staff=desk)
q("add_followup", clinic=C, patient=p2, job=None, due_on="2027-07-01", reason="recall")
ok(len(q("record_history", clinic=C, table="sched_sessions", row=s1)) >= 5, "audit trail for a visit")
q("export_patients", clinic=C)
q("export_payments", clinic=C)
events = q("unsent_events", clinic=C, limit=100)
ok({"appointment.rescheduled", "change.requested", "change.accepted"} <= {e["event"] for e in events},
   "outbox has events")
q("ack_event", clinic=C, event=events[0]["id"], ok=1)

print("logins")
NOW, LATER = "2027-01-04 10:00:00", "2027-01-04 22:00:00"
u = one("create_user", clinic=C, staff=desk, username="desk", password_hash="hash", must_change=1)["id"]
fails(lambda: q("create_user", clinic=C, staff=d1, username="desk", password_hash="x", must_change=1), "UNIQUE",
      "same username twice")
fails(lambda: q("create_user", clinic=C, staff=d1, username="Boss", password_hash="x", must_change=1), "CHECK",
      "username in capitals")
who = lambda: one("login_user", username="desk")
for _ in range(4):
    q("login_failed", clinic=C, user=u, lock_until=LATER)
ok(who()["locked_until"] is None, "four wrong passwords do not lock")
q("login_failed", clinic=C, user=u, lock_until=LATER)
ok(who()["locked_until"] == LATER, "the fifth does")
q("login_succeeded", clinic=C, user=u)
token = lambda h: one("create_token", clinic=C, user=u, token_hash=h, expires_at=LATER)["id"]
session = lambda h, now=NOW: q("session_user", token_hash=h, now=now)
t1, t2 = token("h1"), token("h2")
ok(session("h1") and not session("h1", LATER), "a session expires")
q("revoke_tokens", clinic=C, staff=desk, keep=t2)
ok(session("h2") and not session("h1"), "signing out everywhere else keeps this session")
q("revoke_token", clinic=C, token=t2)
ok(not session("h2"), "logout")
q("set_password", clinic=C, user=u, password_hash="hash2")
ok(one("user_profile", clinic=C, user=u)["must_change_password"] == 0, "own password set")
fails(lambda: q("set_two_step", clinic=C, user=u, secret=None, enabled=1), "CHECK", "2-step without a secret")
q("set_two_step", clinic=C, user=u, secret="S", enabled=1)
code = lambda step: bool(q("use_two_step_code", clinic=C, user=u, step=step))
ok((code(5), code(5), code(4), code(6)) == (True, False, False, True), "a 2-step code works once")
q("reset_login", clinic=C, staff=desk, password_hash="temp")
ok((who()["two_step_enabled"], who()["password_hash"]) == (0, "temp"), "owner reset turns 2-step off")

print("isolation")
C2 = one("create_clinic", name="Other")["id"]
fails(lambda: con.execute(
    "insert into clinical_jobs (clinic_id, patient_id, procedure_id, agreed_price, checkup_skip_reason) "
    "values (?,?,?,1,'x')",
    (C2, p1, rct)), "FOREIGN KEY", "using another clinic's patient")
fails(lambda: q("create_user", clinic=C2, staff=d1, username="spy", password_hash="x", must_change=1), "FOREIGN KEY",
      "a login for another clinic's staff")

print("control")
A = one("save_admin", username="boss", password_hash="x")["id"]
ok(one("save_admin", username="boss", password_hash="y")["id"] == A, "saving the same admin only changes the password")
q("admin_succeeded", admin=A)
for _ in range(5):
    q("admin_failed", admin=A, lock_until=LATER)
ok(one("admin_login", username="boss")["locked_until"] == LATER, "five wrong passwords lock an admin")
T = one("add_admin_token", admin=A, token_hash="c1", expires_at=LATER)["id"]
admin_session = lambda now=NOW: q("admin_session", token_hash="c1", now=now)
ok(admin_session() and not admin_session(LATER), "an admin session expires")
q("revoke_admin_tokens", admin=A, token=T)
ok(not admin_session(), "admin logout")
ok(one("signup_setting")["signup_open"] is None, "sign-up follows the server until we decide")
q("set_signup", open=1)
ok(one("signup_setting")["signup_open"] == 1, "sign-up opened")
q("add_control_log", admin=A, about=C, action="plan", detail="{}")

unused = set(SQL) - used
assert not unused, f"queries never run: {unused}"
print(f"\nAll checks passed; {len(used)} queries ran.")
