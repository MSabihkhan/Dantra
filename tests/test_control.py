"""The admin page: our own login, and what it may do to clinics."""
import json
from dataclasses import replace

import pytest

from app import cli
from app.main import create_app
from app.modules.control.service import ControlService
from tests.conftest import PASSWORD, browser, login, refused
from tests.test_signup import sign_up

URL = "/api/v1/control"
PLAN = {"tier": "basic", "paid_until": "2027-02-28", "grace_days": 7}


def admin(app, password=PASSWORD):
    con = app.state.database.connect()
    ControlService.save_admin(con, "sabih", PASSWORD)
    con.close()
    client = browser(app)
    answer = client.post(f"{URL}/login", json={"username": "Sabih", "password": password})
    assert answer.status_code == 200, answer.text
    assert answer.json() == {"username": "sabih"}
    return client


def test_lists_every_clinic_with_its_plan(app, clinic):
    sign_up(app)
    first, second = admin(app).get(f"{URL}/clinics").json()
    assert (first["name"], first["tier"], first["status"], first["username"]) == ("Clinic", "pilot", "active", "owner")
    assert second == {"id": second["id"], "name": "Smile Studio", "created_at": second["created_at"], "tier": "trial",
                      "paid_until": "2027-01-18", "grace_days": 3, "status": "active", "owner": "Dr Sana Iqbal",
                      "username": "sana.iqbal", "phone": "+923001234567", "email": "sana@example.com",
                      "last_login": second["last_login"]}
    assert second["last_login"]


def test_a_plan_can_be_changed_paused_and_opened_again(app, clinic, sql):
    client = admin(app)
    url = f"{URL}/clinics/{clinic.id}/plan"
    assert client.put(url, json=PLAN).json()["status"] == "active"
    assert clinic.get("/auth/me")["subscription"] == {"tier": "basic", "status": "active", "paid_until": "2027-02-28"}
    assert client.put(url, json=PLAN | {"paid_until": "2027-01-03", "grace_days": 0}).json()["status"] == "read_only"
    body = {"full_name": "Ali", "phone": "03001234567", "contact_consent": True}
    refused(clinic.call("POST", "/patients", body), "subscription_read_only")
    assert client.put(url, json=PLAN | {"paid_until": None}).json()["status"] == "active"
    clinic.patient()
    log = sql("select clinic_id, action, detail from control_log order by id")
    assert [(r["clinic_id"], r["action"]) for r in log] == [(clinic.id, "plan")] * 3
    assert json.loads(log[0]["detail"]) == {"before": {"tier": "pilot", "paid_until": None, "grace_days": 7}, "after": PLAN}


def test_one_clinics_plan_leaves_the_others_alone(app, clinic):
    sign_up(app)
    client = admin(app)
    before = client.get(f"{URL}/clinics").json()[1]
    client.put(f"{URL}/clinics/{clinic.id}/plan", json=PLAN)
    assert client.get(f"{URL}/clinics").json()[1] == before


@pytest.mark.parametrize("change", [{"tier": "Big Plan!"}, {"paid_until": "2027-02-30"}, {"grace_days": -1}, {"extra": 1}])
def test_bad_plans_are_refused(app, clinic, change):
    client = admin(app)
    refused(client.put(f"{URL}/clinics/{clinic.id}/plan", json=PLAN | change), "invalid")
    refused(client.put(f"{URL}/clinics/999/plan", json=PLAN), "not_found")


def test_a_locked_out_owner_gets_a_temporary_password(app, clinic, sql):
    client = admin(app)
    answer = client.post(f"{URL}/clinics/{clinic.id}/reset-owner").json()
    assert answer["username"] == "owner"
    refused(clinic.call("GET", "/auth/me"), "not_logged_in")
    assert login(app, "owner", answer["temporary_password"]).get("/api/v1/auth/me").json()["must_change_password"]
    assert clinic.get("/auth/me", clinic.desk)["username"] == "desk"
    assert answer["temporary_password"] not in str(sql("select * from control_log"))
    refused(client.post(f"{URL}/clinics/999/reset-owner"), "not_found")


def test_the_sign_up_switch_wins_over_the_server_setting(settings, clock):
    app = create_app(replace(settings, signup=False))
    client = admin(app)
    assert client.get(f"{URL}/signup").json() == {"open": False}
    assert client.put(f"{URL}/signup", json={"open": True}).json() == {"open": True}
    assert browser(app).get("/api/v1/signup").json()["open"]
    assert sign_up(app)[1].status_code == 201
    client.put(f"{URL}/signup", json={"open": False})
    refused(sign_up(app, username="second")[1], "forbidden")


def test_staff_and_admin_logins_open_nothing_of_each_other(app, clinic):
    client = admin(app)
    for path in ("/auth/me", "/patients", "/export/patients.csv"):
        refused(client.get("/api/v1" + path), "not_logged_in")
    refused(clinic.call("GET", "/control/clinics"), "not_logged_in")
    staff_token = clinic.owner.cookies["dental_session"]
    refused(browser(app).get(f"{URL}/clinics", headers={"Cookie": f"dental_control={staff_token}"}), "not_logged_in")
    admin_token = next(c.value for c in client.cookies.jar if c.name == "dental_control")
    refused(browser(app).get("/api/v1/patients", headers={"Cookie": f"dental_session={admin_token}"}), "not_logged_in")
    refused(browser(app).post(f"{URL}/login", json={"username": "owner", "password": PASSWORD}), "bad_login")


def test_the_cookie_is_locked_down_and_logout_ends_the_session(app):
    client = admin(app)
    answer = client.post(f"{URL}/login", json={"username": "sabih", "password": PASSWORD})
    cookie = answer.headers["set-cookie"]
    assert all(part in cookie for part in ("HttpOnly", "Secure", "SameSite=strict", "Path=/api/v1/control"))
    token = cookie.split("dental_control=")[1].split(";")[0]
    assert client.post(f"{URL}/logout").status_code == 204
    refused(browser(app).get(f"{URL}/clinics", headers={"Cookie": f"dental_control={token}"}), "not_logged_in")


def test_five_wrong_passwords_lock_and_sessions_expire(app, clock):
    client = admin(app)
    stranger = browser(app)
    for _ in range(5):
        refused(stranger.post(f"{URL}/login", json={"username": "sabih", "password": "wrong"}), "bad_login")
    refused(stranger.post(f"{URL}/login", json={"username": "sabih", "password": PASSWORD}), "locked")
    clock.add(minutes=16)
    assert stranger.post(f"{URL}/login", json={"username": "sabih", "password": PASSWORD}).status_code == 200
    clock.add(hours=12)
    refused(client.get(f"{URL}/clinics"), "not_logged_in")


def test_command_line_makes_an_admin_and_a_new_password_signs_out(app, settings, monkeypatch, capsys):
    client = admin(app)
    monkeypatch.setenv("DENTAL_DB_PATH", str(settings.db_path))
    monkeypatch.setattr(cli, "getpass", lambda _: "another-long-one")
    monkeypatch.setattr(cli._ask, "__defaults__", (lambda _: "Sabih",))
    cli.main(["create-admin"])
    assert "sabih can log in" in capsys.readouterr().out
    refused(client.get(f"{URL}/clinics"), "not_logged_in")
    refused(browser(app).post(f"{URL}/login", json={"username": "sabih", "password": PASSWORD}), "bad_login")
    assert browser(app).post(f"{URL}/login", json={"username": "sabih", "password": "another-long-one"}).status_code == 200
