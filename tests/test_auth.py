import threading
import time
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from types import SimpleNamespace

import pytest

from app.core import security
from app.main import create_app
from tests.conftest import PASSWORD, Clinic, browser, login, refused

ME = {"staff_id", "full_name", "username", "role", "takes_patients", "must_change_password", "two_step_enabled",
      "clinic", "subscription"}


def attempt(app, username="owner", password=PASSWORD, **more):
    return browser(app).post("/api/v1/auth/login", json={"username": username, "password": password, **more})


def test_login_me_and_logout(clinic, sql):
    answer = attempt(clinic.app, "OWNER")
    assert set(answer.json()) == ME
    assert set(answer.json()["clinic"]) == {"public_id", "name"}
    assert answer.json()["subscription"] == {"tier": "pilot", "status": "active", "paid_until": None}
    cookie = answer.headers["set-cookie"]
    assert all(part in cookie for part in ("dental_session=", "HttpOnly", "Secure", "SameSite=strict"))
    token = cookie.split("=")[1].split(";")[0]
    assert token not in str(sql("select * from auth_tokens")) and PASSWORD not in str(sql("select * from auth_users"))
    assert clinic.get("/auth/me") == answer.json()

    person = browser(clinic.app)
    person.cookies.set("dental_session", token)
    assert person.get("/api/v1/auth/me").status_code == 200
    assert person.post("/api/v1/auth/logout").status_code == 204
    copied = browser(clinic.app)
    copied.cookies.set("dental_session", token)
    refused(copied.get("/api/v1/auth/me"), "not_logged_in")


def test_unknown_user_and_wrong_password_look_the_same(clinic):
    assert attempt(clinic.app, "nobody").json() == attempt(clinic.app, password="wrong").json()


def test_five_failures_lock_for_15_minutes(clinic, clock):
    for _ in range(5):
        refused(attempt(clinic.app, password="wrong"), "bad_login")
    refused(attempt(clinic.app), "locked")
    assert attempt(clinic.app).status_code == 423
    assert clinic.owner.get("/api/v1/auth/me").status_code == 200, "open sessions go on"
    clock.add(minutes=14)
    refused(attempt(clinic.app), "locked")
    clock.add(minutes=2)
    assert attempt(clinic.app).status_code == 200


def test_a_good_login_forgets_failures(clinic):
    for _ in range(2):
        for _ in range(4):
            attempt(clinic.app, password="wrong")
        assert attempt(clinic.app).status_code == 200


def test_sessions_expire_after_12_hours(clinic, clock):
    clock.add(hours=11, minutes=59)
    assert clinic.owner.get("/api/v1/auth/me").status_code == 200
    clock.add(minutes=1)
    refused(clinic.owner.get("/api/v1/auth/me"), "not_logged_in")


def test_changing_the_password_signs_out_other_devices(clinic):
    other = login(clinic.app, "desk")
    change = lambda old, new: clinic.call("POST", "/auth/password", {"current_password": old, "new_password": new}, clinic.desk)
    assert "current_password" in refused(change("wrong", "a-new-password"), "invalid")["fields"]
    assert "new_password" in refused(change(PASSWORD, "short"), "invalid")["fields"]
    refused(change(PASSWORD, PASSWORD), "invalid")
    assert change(PASSWORD, " spaces are kept ").status_code == 204
    assert clinic.desk.get("/api/v1/auth/me").status_code == 200
    refused(other.get("/api/v1/auth/me"), "not_logged_in")
    refused(attempt(clinic.app, "desk"), "bad_login")
    refused(attempt(clinic.app, "desk", "spaces are kept"), "bad_login")
    assert attempt(clinic.app, "desk", " spaces are kept ").status_code == 200


def test_new_staff_must_choose_a_password_first(clinic):
    clinic.post("/staff", full_name="New Person", role="receptionist", takes_patients=False, username="New.Person",
                temporary_password="temporary-1")
    person = login(clinic.app, "new.person", "temporary-1")
    assert person.get("/api/v1/auth/me").json()["must_change_password"] is True
    refused(person.get("/api/v1/patients"), "password_change_required")
    refused(person.post("/api/v1/auth/two-step/start"), "password_change_required")
    person.post("/api/v1/auth/password", json={"current_password": "temporary-1", "new_password": "my-own-password"})
    assert person.get("/api/v1/patients").status_code == 200


def test_owner_reset_and_deactivation_sign_staff_out(clinic):
    reset = clinic.call("POST", f"/staff/{clinic.desk_id}/reset-password", {"temporary_password": "temporary-1"})
    assert reset.status_code == 204
    refused(clinic.desk.get("/api/v1/auth/me"), "not_logged_in")
    assert login(clinic.app, "desk", "temporary-1").get("/api/v1/auth/me").json()["must_change_password"]
    clinic.call("PATCH", f"/staff/{clinic.dentist_id}", {"active": False})
    refused(clinic.dentist.get("/api/v1/auth/me"), "not_logged_in")
    refused(attempt(clinic.app, "dentist"), "bad_login")
    clinic.call("PATCH", f"/staff/{clinic.dentist_id}", {"active": True})
    refused(clinic.dentist.get("/api/v1/auth/me"), "not_logged_in")


def test_two_step(clinic, monkeypatch):
    now = [1_800_000_000]
    monkeypatch.setattr(security, "time", SimpleNamespace(time=lambda: now[0], monotonic=time.monotonic))
    start = clinic.post("/auth/two-step/start")
    assert start["otpauth_url"].startswith("otpauth://totp/") and start["secret"] in start["otpauth_url"]
    code = lambda drift=0: security.two_step_code(start["secret"], now[0] // 30 + drift)
    enable = lambda c: clinic.call("POST", "/auth/two-step/enable", {"code": c})
    refused(enable("000000" if code() != "000000" else "111111"), "bad_code")
    assert attempt(clinic.app).status_code == 200, "not on until a code was confirmed"
    assert enable(code()).status_code == 204
    refused(clinic.call("POST", "/auth/two-step/start"), "already_exists")

    refused(attempt(clinic.app), "code_required")
    refused(attempt(clinic.app, password="wrong"), "bad_login")
    refused(attempt(clinic.app, code=code()), "bad_code")  # already used to switch it on
    now[0] += 30
    assert attempt(clinic.app, code=code()).status_code == 200
    refused(attempt(clinic.app, code=code()), "bad_code")
    assert attempt(clinic.app, code=code(1)).status_code == 200, "one step ahead is accepted"
    now[0] += 300
    refused(attempt(clinic.app, code=code(-2)), "bad_code")
    assert attempt(clinic.app, code=code(-1)).status_code == 200, "one step behind is accepted"
    now[0] += 300
    for _ in range(5):
        refused(attempt(clinic.app, code=code(-5)), "bad_code")
    refused(attempt(clinic.app, code=code()), "locked")

    refused(clinic.call("POST", "/auth/two-step/disable", {"password": "wrong"}), "invalid")
    assert clinic.call("POST", "/auth/two-step/disable", {"password": PASSWORD}).status_code == 204
    assert clinic.get("/auth/me")["two_step_enabled"] is False


def test_two_step_codes_match_the_rfc():
    secret = security.base64.b32encode(b"12345678901234567890").decode()
    assert [security.two_step_code(secret, t // 30) for t in (59, 1111111109, 20000000000)] == ["287082", "081804", "353130"]


def test_rate_limit_per_address(settings, clock):
    app = create_app(replace(settings, logins_per_minute=3))
    for _ in range(3):
        refused(attempt(app), "bad_login")
    assert attempt(app).status_code == 429
    refused(attempt(app), "slow_down")
    app.state.limiter._tries["testclient"][0] -= 61  # a minute later
    refused(attempt(app), "bad_login")


@pytest.mark.parametrize("days, status", [(0, "active"), (1, "grace"), (7, "grace"), (8, "read_only")])
def test_subscription_status(clinic, clock, sql, days, status):
    sql("update core_subscriptions set paid_until = '2027-01-04'")
    clock.add(days=days)
    assert login(clinic.app, "owner").get("/api/v1/auth/me").json()["subscription"]["status"] == status


def test_read_only_plan_stops_changes_but_not_reading(clinic, sql):
    patient = clinic.patient()
    visit = clinic.book(patient)
    sql("update core_subscriptions set paid_until = '2026-01-01'")
    for method, path, body in [
        ("POST", "/patients", {"full_name": "A", "phone": "03001234567", "contact_consent": True}),
        ("PATCH", f"/patients/{patient}", {"full_name": "B"}),
        ("POST", "/visits", clinic.visit_body(patient, "15:00", "15:30")),
        ("PATCH", f"/visits/{visit}/status", {"status": "arrived"}),
        ("PUT", f"/visits/{visit}/notes", {"notes": "x"}),
        ("POST", "/branches", {"name": "x"}),
        ("POST", "/followups/queue-dues", None),
        ("PUT", "/settings/portal", {"portal_enabled": True, "move_mode": "off", "cancel_mode": "off",
                                     "change_cutoff_hours": 1, "reminder_hours": 1}),
        ("POST", f"/patients/{patient}/portal-link", {"replace": True}),
        ("DELETE", "/time-off/1", None),
    ]:
        assert clinic.call(method, path, body).status_code == 402, path
    refused(clinic.owner.post(f"/api/v1/patients/{patient}/files", files={"file": ("a.pdf", b"%PDF-1")},
                              data={"kind": "photo"}), "subscription_read_only")
    assert clinic.get("/patients") and clinic.get(f"/visits/{visit}")["status"] == "booked"
    check = {k: v for k, v in clinic.visit_body(patient).items() if k not in ("kind", "complaint", "source")}
    assert len(clinic.post("/schedule/check", **check)) == 3, "looking for clashes changes nothing"
    assert clinic.call("POST", "/auth/password", {"current_password": PASSWORD, "new_password": "another-password"}).status_code == 204
    assert clinic.owner.post("/api/v1/auth/logout").status_code == 204
    assert login(clinic.app, "owner", "another-password")


def test_usernames_are_unique_across_clinics(clinic):
    other = Clinic(clinic.app, "other")
    answer = other.call("POST", "/staff", {"full_name": "X", "role": "dentist", "takes_patients": True, "username": "DESK",
                                           "temporary_password": "temporary-1"})
    assert "username" in refused(answer, "already_exists")["message"]


def test_only_two_password_checks_run_at_once(monkeypatch):
    """Each one takes 64 MB, so a flood of logins must wait in line instead of filling the server's memory."""
    running, most, lock = 0, 0, threading.Lock()

    def slow_verify(*_):
        nonlocal running, most
        with lock:
            running += 1
            most = max(most, running)
        time.sleep(0.02)
        with lock:
            running -= 1
        return True

    monkeypatch.setattr(security, "_hasher", SimpleNamespace(verify=slow_verify))
    with ThreadPoolExecutor(10) as pool:
        assert all(pool.map(lambda _: security.password_matches("a hash", "a password"), range(10)))
    assert most == 2
