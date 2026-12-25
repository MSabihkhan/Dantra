from dataclasses import replace

import pytest

from app import cli
from app.main import create_app
from tests.conftest import MONDAY, PASSWORD, browser, login, refused

FORM = {"clinic_name": "Smile Studio", "full_name": "Dr Sana Iqbal", "phone": "0300 1234567",
        "email": "sana@example.com", "username": "Sana.Iqbal", "password": PASSWORD}


def sign_up(app, **changes):
    client = browser(app)
    return client, client.post("/api/v1/signup", json=FORM | changes)


def test_a_new_clinic_starts_a_trial_and_is_logged_in(app, sql):
    client, answer = sign_up(app)
    assert answer.status_code == 201, answer.text
    me = client.get("/api/v1/auth/me").json()
    assert me == answer.json()
    assert (me["role"], me["username"], me["clinic"]["name"]) == ("owner", "sana.iqbal", "Smile Studio")
    assert me["subscription"] == {"tier": "trial", "status": "active", "paid_until": "2027-02-03"}
    assert [b["name"] for b in client.get("/api/v1/branches").json()] == ["Main branch"]
    assert client.get("/api/v1/staff").json()[0]["phone"] == "+923001234567"
    assert sql("select email from signup_signups") == [{"email": "sana@example.com"}]
    assert login(app, "sana.iqbal")


def test_the_whole_setup_leads_to_a_first_booking(app):
    client, answer = sign_up(app)
    me, branch = answer.json()["staff_id"], client.get("/api/v1/branches").json()[0]["id"]
    chair = client.post("/api/v1/chairs", json={"branch_id": branch, "name": "Chair 1"}).json()["id"]
    hours = {"branch_id": branch, "valid_from": MONDAY, "hours": [{"weekday": 1, "start_time": "10:00", "end_time": "20:00"}]}
    assert client.put(f"/api/v1/working-hours/{me}", json=hours).status_code == 200
    patient = client.post("/api/v1/patients", json={"full_name": "Ali", "phone": "03001234567", "contact_consent": True}).json()["id"]
    visit = client.post("/api/v1/visits", json={
        "branch_id": branch, "patient_id": patient, "dentist_id": me, "chair_id": chair, "kind": "checkup",
        "complaint": "Pain", "source": "phone", "starts_at": f"{MONDAY} 11:00", "ends_at": f"{MONDAY} 11:30"})
    assert visit.status_code == 201, visit.text


def test_a_new_clinic_sees_nothing_of_the_others(app, clinic):
    clinic.patient()
    client, _ = sign_up(app)
    assert client.get("/api/v1/patients", params={"q": "Ali"}).json() == []
    assert client.get("/api/v1/chairs").json() == client.get("/api/v1/procedures").json() == []
    assert len(client.get("/api/v1/staff").json()) == 1


def test_a_taken_username_leaves_nothing_behind(app, sql):
    sign_up(app)
    client, answer = sign_up(app, clinic_name="Second")
    assert refused(answer, "already_exists")["message"] == "That username is taken."
    refused(client.get("/api/v1/auth/me"), "not_logged_in")
    assert sql("select name from core_clinics") == [{"name": "Smile Studio"}]


@pytest.mark.parametrize("field, value", [
    ("clinic_name", " "), ("full_name", ""), ("phone", "123"), ("email", "sana"), ("username", "a b"), ("password", "short")])
def test_bad_fields_are_named(app, sql, field, value):
    assert field in refused(sign_up(app, **{field: value})[1], "invalid")["fields"]
    assert sql("select * from core_clinics") == []


def test_closed_unless_switched_on(settings, clock):
    app = create_app(replace(settings, signup=False))
    assert browser(app).get("/api/v1/signup").json() == {"open": False, "trial_days": 30}
    refused(sign_up(app)[1], "forbidden")


def test_sign_ups_are_limited_per_address(settings, clock):
    app = create_app(replace(settings, signups_per_hour=2))
    assert sign_up(app)[1].status_code == 201
    refused(sign_up(app)[1], "already_exists")
    refused(sign_up(app, username="third")[1], "slow_down")


def test_the_trial_ends_after_its_grace(app, clock):
    client, _ = sign_up(app)
    for day, status in (("2027-02-03", "active"), ("2027-02-04", "grace"), ("2027-02-06", "grace"), ("2027-02-07", "read_only")):
        clock.set(f"{day} 09:00")
        assert login(app, "sana.iqbal").get("/api/v1/auth/me").json()["subscription"]["status"] == status


def test_command_line_lists_clinics_and_lets_an_owner_back_in(app, settings, monkeypatch, capsys):
    client, _ = sign_up(app)
    monkeypatch.setenv("DENTAL_DB_PATH", str(settings.db_path))
    cli.main(["clinics"])
    listed = capsys.readouterr().out
    assert all(part in listed for part in ("Smile Studio", "trial", "2027-02-03", "Dr Sana Iqbal", "+923001234567", "sana@example.com"))
    cli.main(["reset-password", "--username", "Sana.Iqbal"])
    password = capsys.readouterr().out.splitlines()[0].split(": ")[1]
    refused(client.get("/api/v1/auth/me"), "not_logged_in")
    assert login(app, "sana.iqbal", password).get("/api/v1/auth/me").json()["must_change_password"]
    with pytest.raises(SystemExit):
        cli.main(["reset-password", "--username", "nobody"])
