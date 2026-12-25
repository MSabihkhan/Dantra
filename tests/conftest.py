"""A fresh clinic for every test. The clock stands still on a Monday morning until a test moves it."""
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.core import config, security
from app.core.config import PAKISTAN, Settings
from app.core.database import Database
from app.main import create_app
from app.modules.clinic.service import ClinicService

PASSWORD = "correct-horse-1"
MONDAY = "2027-01-04"
SECRET = "test-secret-test-secret-test-secret"


class Clock:
    def __init__(self):
        self.set(f"{MONDAY} 09:00")

    def set(self, text):
        self.value = datetime.strptime(text, "%Y-%m-%d %H:%M").replace(tzinfo=PAKISTAN)

    def add(self, **delta):
        self.value += timedelta(**delta)


@pytest.fixture
def clock(monkeypatch):
    clock = Clock()
    monkeypatch.setattr(config, "now", lambda: clock.value)
    return clock


@pytest.fixture(scope="session", autouse=True)
def fast_passwords():
    """Real Argon2, cheaper settings: only the speed of the tests changes."""
    security._hasher = security.PasswordHasher(time_cost=1, memory_cost=1024, parallelism=1)
    security._NOBODY = security._hasher.hash("nobody")


@pytest.fixture
def settings(tmp_path):
    return Settings(db_path=tmp_path / "test.db", files_dir=tmp_path / "files", web_dir=tmp_path / "dist",
                    portal_secret=SECRET, site_url="https://clinic.test", logins_per_minute=1000,
                    portal_opens_per_minute=1000, signup=True, signups_per_hour=1000)


@pytest.fixture
def app(settings, clock):
    return create_app(settings)


def browser(app):
    return TestClient(app, base_url="https://testserver", headers={"X-Requested-With": "dental"},
                      raise_server_exceptions=False)


def login(app, username, password=PASSWORD, **more):
    client = browser(app)
    answer = client.post("/api/v1/auth/login", json={"username": username, "password": password, **more})
    assert answer.status_code == 200, answer.text
    return client


class Clinic:
    """One clinic with an owner, a dentist and a receptionist, two chairs, and short helpers over HTTP."""

    def __init__(self, app, prefix=""):
        self.app = app
        con = app.state.database.connect()
        principal = ClinicService.create_clinic(con, f"{prefix}Clinic", "Main", "Olivia Owner", f"{prefix}owner", PASSWORD)
        con.close()
        self.id, self.owner_id = principal.clinic_id, principal.staff_id
        self.owner = login(app, f"{prefix}owner")
        self.branch = self.get("/branches")[0]["id"]
        self.chair, self.chair2 = (self.post("/chairs", branch_id=self.branch, name=n)["id"] for n in ("Chair 1", "Chair 2"))
        self.dentist_id = self.staff(f"{prefix}dentist", "dentist", True)
        self.desk_id = self.staff(f"{prefix}desk", "receptionist", False)
        self.dentist, self.desk = login(app, f"{prefix}dentist"), login(app, f"{prefix}desk")
        for dentist in (self.owner_id, self.dentist_id):
            self.hours(dentist)
        self.filling = self.procedure("Filling", 6000)
        self.scaling = self.procedure("Scaling", 4000)

    def call(self, method, path, body=None, who=None, **params):
        answer = (who or self.owner).request(method, "/api/v1" + path, json=body, params=params)
        return answer

    def get(self, path, who=None, **params):
        answer = self.call("GET", path, who=who, **params)
        assert answer.status_code == 200, answer.text
        return answer.json()

    def post(self, path, who=None, **body):
        answer = self.call("POST", path, body, who)
        assert answer.status_code in (200, 201), answer.text
        return answer.json()

    def staff(self, username, role, takes_patients):
        staff = self.post("/staff", full_name=username.title(), role=role, takes_patients=takes_patients,
                          username=username, temporary_password=PASSWORD)
        con = self.app.state.database.connect()  # skip the forced password change
        con.execute("update auth_users set must_change_password = 0 where staff_id = ?", (staff["id"],))
        con.close()
        return staff["id"]

    def hours(self, dentist, start="10:00", end="20:00", valid_from="2026-01-01"):
        answer = self.call("PUT", f"/working-hours/{dentist}", {
            "branch_id": self.branch, "valid_from": valid_from,
            "hours": [{"weekday": d, "start_time": start, "end_time": end} for d in range(1, 8)]})
        assert answer.status_code == 200, answer.text
        return answer.json()

    def procedure(self, name, price, **more):
        return self.post("/procedures", name=name, default_price=price, default_sessions=1, default_minutes=30,
                         active=True, **more)["id"]

    def patient(self, name="Ali Raza", phone="0300 1234567", **more):
        return self.post("/patients", full_name=name, phone=phone, contact_consent=True, **more)["id"]

    def job(self, patient, procedure=None, **more):
        return self.post("/jobs", patient_id=patient, procedure_id=procedure or self.filling,
                         checkup_skip_reason="Started elsewhere", **more)["id"]

    def visit_body(self, patient, start="11:00", end="11:30", day=MONDAY, **more):
        return {"branch_id": self.branch, "patient_id": patient, "dentist_id": self.dentist_id, "chair_id": self.chair,
                "kind": "checkup", "complaint": "Pain", "source": "phone",
                "starts_at": f"{day} {start}", "ends_at": f"{day} {end}"} | more

    def book(self, patient, start="11:00", end="11:30", day=MONDAY, who=None, **more):
        return self.post("/visits", who or self.desk, **self.visit_body(patient, start, end, day, **more))["id"]

    def finished_checkup(self, patient, **where):
        visit = self.book(patient, **where)
        for status in ("arrived", "completed"):
            assert self.call("PATCH", f"/visits/{visit}/status", {"status": status}).status_code == 200
        return visit

    def pay(self, *lines, method="cash", **more):
        return self.call("POST", "/payments", {"branch_id": self.branch, "method": method,
                                               "lines": [{"job_id": j, "amount": a} for j, a in lines], **more}, self.desk)


@pytest.fixture
def clinic(app):
    return Clinic(app)


@pytest.fixture
def sql(app):
    """Looks behind the API."""
    con = Database(app.state.settings.db_path).connect()
    yield lambda text, *values: [dict(r) for r in con.execute(text, values).fetchall()]
    con.close()


def refused(answer, code):
    assert answer.json().get("error", {}).get("code") == code, (answer.status_code, answer.text)
    assert answer.json()["error"]["message"]
    return answer.json()["error"]
