import base64
import hashlib
import hmac
import json
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path

import pytest

from app.core import config
from app.main import create_app
from app.modules.portal.links import make_token
from tests.conftest import MONDAY, SECRET, Clinic, browser, login, refused

TUESDAY, WEDNESDAY = "2027-01-05", "2027-01-06"
HOME = {"patient", "clinic", "settings", "upcoming", "past"}
PORTAL_VISIT = {"id", "kind", "starts_at", "ends_at", "status", "dentist", "branch", "branch_phone", "treatments",
                "can_move", "can_cancel", "change_deadline", "request"}


def rules(clinic, **change):
    body = {"portal_enabled": True, "move_mode": "self", "cancel_mode": "self", "change_cutoff_hours": 24,
            "reminder_hours": 24} | change
    answer = clinic.call("PUT", "/settings/portal", body)
    assert answer.status_code == 200 and answer.json() == body, answer.text


def token_of(clinic, patient, **body):
    link = clinic.call("POST", f"/patients/{patient}/portal-link", body, login(clinic.app, "desk")).json()
    assert link["url"].startswith("https://clinic.test/my#") and set(link) == {"url", "expires_on"}
    return link["url"].split("#")[1]


def open_token(app, token):
    client = browser(app)
    return client, client.post("/api/v1/portal/session", json={"token": token})


def portal(clinic, patient):
    client, answer = open_token(clinic.app, token_of(clinic, patient))
    assert answer.status_code == 200, answer.text
    return client


def move(client, visit, start, **more):
    return client.post(f"/api/v1/portal/visits/{visit}/move", json={"starts_at": start, **more})


def cancel(client, visit, **more):
    return client.post(f"/api/v1/portal/visits/{visit}/cancel", json=more)


@pytest.fixture
def ali(clinic):
    """A patient with a visit on Wednesday 11:00 (the clock says Monday 09:00)."""
    patient = clinic.patient("Ali Raza", email="ali@example.com", medical_alerts="Hepatitis")
    return patient, clinic.book(patient, day=WEDNESDAY, complaint="Secret complaint")


# ----- The link -----
def test_token_has_the_agreed_format(clinic, ali, clock):
    token = token_of(clinic, ali[0])
    expires = int(clock.value.timestamp()) + 60 * 86400
    body = f"{ali[0]}.1.{expires}"
    mac = hmac.new(SECRET.encode(), f"portal:{body}".encode(), hashlib.sha256).digest()
    assert token == f"{body}.{base64.urlsafe_b64encode(mac).decode().rstrip('=')}"


def test_opening_a_link(clinic, ali, sql):
    client, answer = open_token(clinic.app, token_of(clinic, ali[0]))
    cookie = answer.headers["set-cookie"]
    for part in ("dental_portal=", "HttpOnly", "SameSite=strict", "Secure", "Path=/api/v1/portal", "Max-Age=3600"):
        assert part in cookie
    assert client.cookies["dental_portal"] not in str(sql("select * from portal_sessions"))
    assert client.get("/api/v1/portal/me").json() == answer.json()


def test_forged_and_broken_tokens(clinic, ali, clock):
    good = token_of(clinic, ali[0])
    patient, version, expires, signature = good.split(".")
    other = clinic.patient("Sara")
    for bad in (f"{other}.{version}.{expires}.{signature}", f"{patient}.2.{expires}.{signature}",
                f"{patient}.{version}.{int(expires) + 1}.{signature}", good[:-1], good + "A", good + "=", "", "...", "a.b.c.d",
                make_token("another-secret-another-secret-123", ali[0], 1, int(expires)), "۱.1.1.x", "x\x00"):
        refused(open_token(clinic.app, bad)[1], "link_expired")
    surrogate = browser(clinic.app).post("/api/v1/portal/session", content='{"token": "a.\\ud800"}',
                                         headers={"Content-Type": "application/json"})
    refused(surrogate, "invalid")
    refused(open_token(clinic.app, make_token(SECRET, 999, 1, int(expires)))[1], "link_expired")
    clock.add(days=59, hours=23)
    assert open_token(clinic.app, good)[1].status_code == 200
    clock.add(hours=1)
    refused(open_token(clinic.app, good)[1], "link_expired")


def test_session_ends_after_an_hour(clinic, ali, clock):
    client = portal(clinic, ali[0])
    clock.add(minutes=59)
    assert client.get("/api/v1/portal/me").status_code == 200
    clock.add(minutes=1)
    refused(client.get("/api/v1/portal/me"), "link_expired")


def test_replacing_a_link_stops_the_old_one_and_its_sessions(clinic, ali):
    old, client = token_of(clinic, ali[0]), portal(clinic, ali[0])
    assert token_of(clinic, ali[0]) == old, "asking again does not replace it"
    new = token_of(clinic, ali[0], replace=True)
    refused(open_token(clinic.app, old)[1], "link_expired")
    refused(client.get("/api/v1/portal/me"), "link_expired")
    assert open_token(clinic.app, new)[1].status_code == 200


def test_switching_the_portal_off(clinic, ali, settings):
    token, client = token_of(clinic, ali[0]), portal(clinic, ali[0])
    rules(clinic, portal_enabled=False)
    refused(open_token(clinic.app, token)[1], "link_expired")
    refused(client.get("/api/v1/portal/me"), "link_expired")
    refused(clinic.call("POST", f"/patients/{ali[0]}/portal-link", {}), "change_not_allowed")
    rules(clinic)
    without = create_app(replace(settings, portal_secret=None))
    refused(open_token(without, token)[1], "link_expired")
    session = client.cookies["dental_portal"]
    stranger = browser(without)
    stranger.cookies.set("dental_portal", session)
    refused(stranger.get("/api/v1/portal/me"), "link_expired")


def test_staff_and_portal_cookies_do_not_mix(clinic, ali):
    client = portal(clinic, ali[0])
    staff_token, portal_token = clinic.owner.cookies["dental_session"], client.cookies["dental_portal"]
    refused(clinic.owner.get("/api/v1/portal/me"), "link_expired")
    refused(client.get(f"/api/v1/patients/{ali[0]}"), "not_logged_in")
    mixed = browser(clinic.app)  # each token under the other one's cookie name
    mixed.cookies.set("dental_portal", staff_token)
    mixed.cookies.set("dental_session", portal_token)
    refused(mixed.get("/api/v1/portal/me"), "link_expired")
    refused(mixed.get(f"/api/v1/patients/{ali[0]}"), "not_logged_in")


def test_opening_links_is_rate_limited(settings, clock):
    app = create_app(replace(settings, portal_opens_per_minute=2))
    codes = [open_token(app, "x")[1].json()["error"]["code"] for _ in range(3)]
    assert codes == ["link_expired", "link_expired", "slow_down"]


# ----- What the patient sees -----
def test_home_shows_only_agreed_fields(clinic, ali, clock):
    patient, visit = ali
    job = clinic.job(patient, tooth="36")
    clinic.pay((job, 777))
    clinic.book(patient, "15:00", "15:30", day=WEDNESDAY, kind="treatment", complaint=None, job_ids=[job])
    clinic.book(clinic.patient("Sara Someone"), "12:00", "12:30", day=WEDNESDAY)
    old = clinic.finished_checkup(patient, day=MONDAY, start="10:00", end="10:30")
    clinic.call("PUT", f"/visits/{old}/notes", {"notes": "Private note"})
    clock.set(f"{MONDAY} 12:00")
    client = portal(clinic, patient)
    home = client.get("/api/v1/portal/me").json()
    assert set(home) == HOME and home["patient"] == "Ali"
    assert set(home["clinic"]) == {"name", "branches"} and set(home["clinic"]["branches"][0]) == {"name", "address", "phone"}
    assert home["settings"] == {"move_mode": "self", "cancel_mode": "self", "change_cutoff_hours": 24}
    assert [v["starts_at"][11:] for v in home["upcoming"]] == ["11:00", "15:00"] and [v["id"] for v in home["past"]] == [old]
    for shown in home["upcoming"] + home["past"]:
        assert set(shown) == PORTAL_VISIT
    assert home["upcoming"][1]["treatments"] == ["Filling"] and home["upcoming"][0]["treatments"] == []
    assert home["upcoming"][0]["change_deadline"] == f"{TUESDAY} 11:00"
    assert home["past"][0]["can_move"] is home["past"][0]["can_cancel"] is False
    slots = client.get(f"/api/v1/portal/visits/{visit}/slots", params={"from": WEDNESDAY, "days": 1}).json()
    assert set(slots[0]) == {"starts_at", "ends_at"}
    seen = json.dumps([home, slots, move(client, visit, f"{WEDNESDAY} 16:00").json(), cancel(client, visit).json()])
    for private in ("Raza", "Sara", "+92300", "ali@", "Private", "Secret", "Hepatitis", "777", "6000", "cancel_reason"):
        assert private not in seen, private


def test_past_holds_ten(clinic, clock):
    patient = clinic.patient()
    for n in range(12):
        clinic.book(patient, f"{10 + n % 6}:00", f"{10 + n % 6}:30", day=TUESDAY if n < 6 else WEDNESDAY)
    clock.set("2027-01-20 09:00")
    home = portal(clinic, patient).get("/api/v1/portal/me").json()
    assert len(home["past"]) == 10 and home["past"][0]["starts_at"] == f"{WEDNESDAY} 15:00" and home["upcoming"] == []


# ----- Changing a visit alone -----
def test_slots_are_the_same_dentist_and_length(clinic, ali, clock):
    patient, visit = ali
    clinic.book(clinic.patient("Sara"), "14:00", "14:30", day=WEDNESDAY)  # same dentist
    clinic.book(patient, "17:00", "17:30", day=WEDNESDAY, dentist_id=clinic.owner_id, chair_id=clinic.chair2)  # Ali elsewhere
    client = portal(clinic, patient)
    get = lambda **q: client.get(f"/api/v1/portal/visits/{visit}/slots", params=q)
    times = [s["starts_at"] for s in get(**{"from": WEDNESDAY, "days": 0}).json()]
    assert times[:2] == [f"{WEDNESDAY} 10:00", f"{WEDNESDAY} 10:30"] and times[-1] == f"{WEDNESDAY} 19:30"
    assert not {f"{WEDNESDAY} {t}" for t in ("11:00", "14:00", "17:00")} & set(times)
    early = [s["starts_at"] for s in get(**{"from": MONDAY, "days": 1}).json()]
    assert early[0] == f"{TUESDAY} 10:00", "24 hours ahead at the earliest"
    clock.add(hours=2, minutes=1)
    client = portal(clinic, patient)  # the first session has ended
    assert get(**{"from": MONDAY, "days": 1}).json()[0]["starts_at"] == f"{TUESDAY} 11:30"
    assert get(**{"from": "2027-03-06", "days": 14}).json() == []
    assert get(**{"from": "2027-03-04", "days": 14}).json()[-1]["starts_at"].startswith("2027-03-05"), "60 days ahead"
    refused(get(**{"from": MONDAY, "days": 15}), "invalid")


def test_self_move(clinic, ali, sql):
    patient, visit = ali
    clinic.book(clinic.patient("Sara"), "15:00", "15:30", day=WEDNESDAY, dentist_id=clinic.owner_id)  # chair 1 is taken
    clinic.call("PATCH", f"/visits/{visit}/status", {"status": "confirmed"})
    client = portal(clinic, patient)
    home = move(client, visit, f"{WEDNESDAY} 15:00", message="Thanks")
    assert home.status_code == 200 and home.json()["upcoming"][0]["starts_at"] == f"{WEDNESDAY} 15:00"
    after = clinic.get(f"/visits/{visit}")
    assert (after["chair_id"], after["dentist_id"], after["status"], after["ends_at"], after["override_reason"]) == (
        clinic.chair2, clinic.dentist_id, "booked", f"{WEDNESDAY} 15:30", None)
    last = clinic.get("/audit", table="sched_sessions", row_id=visit)[-1]
    assert (last["actor"], last["by"]) == ("patient", None)
    assert "appointment.rescheduled" in [e["event"] for e in sql("select event from platform_outbox_events")]


def test_only_offered_times_are_accepted(clinic, ali):
    patient, visit = ali
    clinic.book(clinic.patient("Sara"), "14:00", "14:30", day=WEDNESDAY)
    clinic.post("/time-off", dentist_id=clinic.dentist_id, starts_at="2027-01-07 00:00", ends_at="2027-01-08 00:00", reason="Leave")
    client = portal(clinic, patient)
    for start in (f"{WEDNESDAY} 14:00", f"{WEDNESDAY} 13:45", f"{WEDNESDAY} 09:00", f"{WEDNESDAY} 20:00", "2027-01-07 12:00",
                  f"{WEDNESDAY} 11:00", "2027-05-03 12:00"):
        refused(move(client, visit, start), "slot_not_available")
    refused(move(client, visit, f"{MONDAY} 15:00"), "too_late_to_change")
    refused(client.post(f"/api/v1/portal/visits/{visit}/move", json={"starts_at": f"{WEDNESDAY} 16:00", "dentist_id": 1}), "invalid")
    assert clinic.get(f"/visits/{visit}")["starts_at"] == f"{WEDNESDAY} 11:00"
    clinic.call("PATCH", f"/staff/{clinic.dentist_id}", {"active": False})
    refused(move(client, visit, f"{WEDNESDAY} 16:00"), "slot_not_available")


def test_times_after_midnight_can_be_chosen(clinic, ali):
    clinic.hours(clinic.dentist_id, "20:00", "02:00", WEDNESDAY)
    client = portal(clinic, ali[0])
    listed = client.get(f"/api/v1/portal/visits/{ali[1]}/slots", params={"from": "2027-01-07", "days": 0}).json()
    assert listed[0]["starts_at"] == "2027-01-07 00:00"
    assert move(client, ali[1], "2027-01-07 00:30").status_code == 200


def test_self_cancel(clinic, ali):
    client = portal(clinic, ali[0])
    home = cancel(client, ali[1], message="Travelling").json()
    assert home["upcoming"] == [] and home["past"][0]["status"] == "cancelled"
    assert clinic.get(f"/visits/{ali[1]}")["cancel_reason"] == "Patient cancelled online: Travelling"
    refused(cancel(client, ali[1]), "change_not_allowed")
    refused(move(client, ali[1], f"{WEDNESDAY} 16:00"), "change_not_allowed")


def test_the_cutoff_to_the_minute(clinic, ali, clock):
    patient, visit = ali  # Wednesday 11:00, so Tuesday 11:00 is the last moment
    clock.set(f"{TUESDAY} 11:00")
    client = portal(clinic, patient)
    assert client.get("/api/v1/portal/me").json()["upcoming"][0]["can_move"] is True
    assert move(client, visit, f"{WEDNESDAY} 11:30").status_code == 200
    assert move(client, visit, f"{WEDNESDAY} 11:00").status_code == 200, "a new time exactly 24 hours ahead"
    clock.add(seconds=1)
    shown = client.get("/api/v1/portal/me").json()["upcoming"][0]
    assert shown["can_move"] is shown["can_cancel"] is False
    refused(move(client, visit, f"{WEDNESDAY} 16:00"), "too_late_to_change")
    refused(cancel(client, visit), "too_late_to_change")
    refused(client.get(f"/api/v1/portal/visits/{visit}/slots", params={"from": WEDNESDAY, "days": 1}), "too_late_to_change")
    clinic.owner = login(clinic.app, "owner")
    rules(clinic, change_cutoff_hours=2)
    assert client.get("/api/v1/portal/me").json()["upcoming"][0]["can_cancel"] is True
    assert cancel(client, visit).status_code == 200


def test_another_patients_visit_does_not_exist(app, clinic, ali):
    sara = clinic.patient("Sara")
    other = Clinic(app, "other")
    foreign = other.book(other.patient(), day=WEDNESDAY)
    client = portal(clinic, sara)
    for visit in (ali[1], foreign, 999):
        refused(move(client, visit, f"{WEDNESDAY} 16:00"), "not_found")
        refused(cancel(client, visit), "not_found")
        refused(client.get(f"/api/v1/portal/visits/{visit}/slots", params={"from": WEDNESDAY, "days": 1}), "not_found")
    rules(clinic, move_mode="request")
    move(portal(clinic, ali[0]), ali[1], f"{WEDNESDAY} 16:00")
    request = clinic.get("/change-requests")[0]["id"]
    refused(client.delete(f"/api/v1/portal/requests/{request}"), "not_found")
    assert other.get("/change-requests") == []


@pytest.mark.parametrize("attempt", range(3))
def test_two_patients_race_for_one_slot(clinic, ali, attempt):
    sara = clinic.patient("Sara")
    visits = [ali, (sara, clinic.book(sara, "12:00", "12:30", day=WEDNESDAY))]
    clients = [(portal(clinic, patient), visit) for patient, visit in visits]
    with ThreadPoolExecutor(2) as pool:
        answers = list(pool.map(lambda c: move(*c, f"{WEDNESDAY} 16:00"), clients))
    assert sorted(a.status_code for a in answers) == [200, 409]
    refused(next(a for a in answers if a.status_code == 409), "slot_not_available")


def test_a_ended_plan_makes_the_portal_read_only(clinic, ali, sql):
    client = portal(clinic, ali[0])
    sql("update core_subscriptions set paid_until = '2026-01-01'")
    answer = move(client, ali[1], f"{WEDNESDAY} 16:00")
    assert answer.status_code == 402 and "plan" not in refused(answer, "subscription_read_only")["message"]
    client = portal(clinic, ali[0])
    assert client.get("/api/v1/portal/me").json()["upcoming"][0]["can_move"] is False


# ----- Requests and "off" -----
def test_off_means_call_the_clinic(clinic, ali):
    rules(clinic, move_mode="off", cancel_mode="off")
    client = portal(clinic, ali[0])
    shown = client.get("/api/v1/portal/me").json()["upcoming"][0]
    assert shown["can_move"] is shown["can_cancel"] is False
    refused(move(client, ali[1], f"{WEDNESDAY} 16:00"), "change_not_allowed")
    refused(cancel(client, ali[1]), "change_not_allowed")


def test_a_request_waits_for_staff(clinic, ali):
    rules(clinic, move_mode="request")
    client = portal(clinic, ali[0])
    refused(move(client, ali[1], f"{MONDAY} 15:00"), "too_late_to_change")
    shown = move(client, ali[1], f"{WEDNESDAY} 16:00", message="After work").json()["upcoming"][0]
    assert shown["starts_at"] == f"{WEDNESDAY} 11:00", "nothing moves yet"
    assert shown["request"] == {"id": shown["request"]["id"], "kind": "move", "wanted_start": f"{WEDNESDAY} 16:00"}
    refused(move(client, ali[1], f"{WEDNESDAY} 17:00"), "request_already_waiting")
    waiting = clinic.get("/change-requests", clinic.desk)
    assert set(waiting[0]) == {"id", "kind", "wanted_start", "message", "visit"}
    assert waiting[0]["message"] == "After work" and waiting[0]["visit"]["id"] == ali[1]

    clinic.book(clinic.patient("Sara"), "16:00", "16:30", day=WEDNESDAY, dentist_id=clinic.owner_id)  # takes chair 1
    accept = lambda **body: clinic.call("POST", f"/change-requests/{waiting[0]['id']}/accept", body, clinic.desk)
    refused(accept(chair_id=clinic.chair), "chair_clash")
    assert len(clinic.get("/change-requests")) == 1, "a refused move leaves the request waiting"
    moved = accept(reply="See you then").json()
    assert (moved["starts_at"], moved["ends_at"], moved["chair_id"]) == (
        f"{WEDNESDAY} 16:00", f"{WEDNESDAY} 16:30", clinic.chair2)
    refused(accept(), "request_already_answered")
    assert clinic.get("/change-requests") == []
    assert client.get("/api/v1/portal/me").json()["upcoming"][0]["request"] is None


def test_accepting_at_another_time_declining_and_withdrawing(clinic, ali):
    rules(clinic, move_mode="request", cancel_mode="request")
    client = portal(clinic, ali[0])
    ask = lambda: move(client, ali[1], f"{WEDNESDAY} 16:00").json()["upcoming"][0]["request"]["id"]
    answer = lambda request, how, **body: clinic.call("POST", f"/change-requests/{request}/{how}", body, clinic.desk)
    moved = answer(ask(), "accept", starts_at=f"{WEDNESDAY} 18:00").json()
    assert (moved["starts_at"], moved["ends_at"]) == (f"{WEDNESDAY} 18:00", f"{WEDNESDAY} 18:30")
    request = ask()
    assert answer(request, "decline", reply="Sorry").status_code == 204
    refused(answer(request, "decline"), "request_already_answered")
    refused(client.delete(f"/api/v1/portal/requests/{request}"), "request_already_answered")
    assert client.delete(f"/api/v1/portal/requests/{ask()}").json()["upcoming"][0]["request"] is None
    request = cancel(client, ali[1], message="Moving away").json()["upcoming"][0]["request"]["id"]
    cancelled = answer(request, "accept").json()
    assert (cancelled["status"], cancelled["cancel_reason"]) == ("cancelled", "Patient cancelled online: Moving away")


@pytest.mark.parametrize("how", ["move", "cancel"])
def test_changing_alone_closes_a_waiting_request(clinic, ali, sql, how):
    rules(clinic, move_mode="request")
    client = portal(clinic, ali[0])
    move(client, ali[1], f"{WEDNESDAY} 16:00")
    rules(clinic)
    answer = move(client, ali[1], f"{WEDNESDAY} 17:00") if how == "move" else cancel(client, ali[1])
    assert answer.status_code == 200
    assert clinic.get("/change-requests") == []
    assert sql("select status from sched_change_requests") == [{"status": "withdrawn"}]


def test_settings_are_checked_and_logged(clinic):
    rules(clinic, change_cutoff_hours=0, reminder_hours=168)
    good = clinic.get("/settings/portal", clinic.desk)
    for wrong in ({"change_cutoff_hours": 169}, {"change_cutoff_hours": -1}, {"reminder_hours": 0}, {"move_mode": "maybe"},
                  {"portal_enabled": None}):
        refused(clinic.call("PUT", "/settings/portal", good | wrong), "invalid")
    good.pop("reminder_hours")
    refused(clinic.call("PUT", "/settings/portal", good), "invalid")
    entry = clinic.get("/audit", table="portal_settings", row_id=clinic.id)[0]
    assert entry["by"] == "Olivia Owner" and entry["new_row"]["reminder_hours"] == 168


def test_a_link_made_by_the_email_add_on_opens_the_portal(clinic, monkeypatch):
    monkeypatch.syspath_prepend(str(Path(__file__).parents[1] / "addons" / "appointment_emails"))
    from portal_link import portal_link

    patient = clinic.patient()
    make = lambda version: portal_link("https://clinic.test/", SECRET, patient, version, config.now()).split("#")[1]
    assert open_token(clinic.app, make(1))[1].status_code == 200
    token_of(clinic, patient, replace=True)
    assert open_token(clinic.app, make(1))[1].status_code == 401
    assert open_token(clinic.app, make(2))[1].status_code == 200
