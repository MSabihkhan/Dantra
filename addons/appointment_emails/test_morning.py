"""The dentist's morning email. Nothing real is ever sent."""
import sys
from datetime import datetime, timedelta
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))
import run  # noqa: E402
from fake_clinic import FakeClinic  # noqa: E402

MONDAY = "2027-01-04"  # the made-up clinic is open 9 AM to 9 PM, every day


class Box:
    user = "us@example.com"

    def __init__(self, tmp_path):
        self.sent, self.broken = [], False
        self.c = FakeClinic(tmp_path / "clinic.db")
        self.c.con.execute("update core_staff set email = 'hina@example.com'")
        self.env = {"DENTAL_DB_PATH": str(tmp_path / "clinic.db"), "DENTAL_EMAIL_CLINICS": "1", "DENTAL_SITE_URL": "https://app.test"}
        self.ali = self.c.patient("Ali Raza", "ali@example.com")

    def send(self, message):
        if self.broken:
            raise ConnectionError
        self.sent.append(message)

    def run(self, at, **env):
        mailer = run.connect(self.env, self)
        mailer.now = lambda: datetime.strptime(at, "%Y-%m-%d %H:%M")
        before = len(self.sent)
        run.connect_morning(self.env | env, mailer).run_once()
        mailer.clinic.close(), mailer.own.close()
        return [m["Subject"] for m in self.sent[before:]]

    def off(self, start, end, **where):
        self.c._add("sched_time_off", clinic_id=self.c.clinic, starts_at=start, ends_at=end, reason="Leave", **where)

    def text(self):
        return self.sent[-1].get_body(("plain",)).get_content()


@pytest.fixture
def box(tmp_path):
    return Box(tmp_path)


def test_one_hour_before_the_day_starts_and_only_once(box):
    box.c.book(box.ali, f"{MONDAY} 10:00")
    v = box.c.book(box.c.patient("Sana <b>Malik</b>", None), f"{MONDAY} 17:00")
    box.c.status(v, "confirmed")
    box.c.book(box.ali, "2027-01-05 10:00")
    assert box.run(f"{MONDAY} 07:59") == []
    assert box.run(f"{MONDAY} 08:00") == ["Today: 2 visits, first at 10:00 AM"]
    assert box.run(f"{MONDAY} 08:01") == []
    assert box.sent[0]["To"] == "hina@example.com"
    text, html = box.text(), box.sent[0].get_body(("html",)).get_content()
    assert "Good morning Dr Hina Qureshi" in text and "2 visits, from 10:00 AM to 5:30 PM. 1 not confirmed yet." in text
    assert "10:00 AM  Ali Raza: Checkup (Chair 1, not confirmed)" in text and "https://app.test" in text
    assert "<b>Malik" not in html and "&lt;b&gt;Malik" in html
    assert box.run("2027-01-05 08:00") == ["Today: 1 visit, first at 10:00 AM"]


def test_private_details_stay_in_the_app(box):
    box.c.con.execute("update patient_patients set medical_alerts = 'Hepatitis C'")
    box.c.book(box.ali, f"{MONDAY} 10:00")
    box.run(f"{MONDAY} 08:00")
    both = box.sent[0].as_string() + box.text()
    assert "medical alert, see the app" in both
    assert not any(secret in both for secret in ("Hepatitis", "+92321", "Tooth pain"))


def test_an_empty_day_and_cancelled_visits(box):
    box.c.status(box.c.book(box.ali, f"{MONDAY} 10:00"), "cancelled")
    assert box.run(f"{MONDAY} 08:30") == ["Today: no visits booked yet"]


def test_day_off_and_late_start(box):
    box.off(f"{MONDAY} 00:00", "2027-01-05 00:00", dentist_id=box.c.dentist)
    box.off("2027-01-05 00:00", "2027-01-05 14:00")  # the whole clinic is closed until 2 PM
    assert box.run(f"{MONDAY} 08:30") == []
    assert box.run("2027-01-05 08:30") == []
    assert box.run("2027-01-05 13:00") == ["Today: no visits booked yet"]


def test_a_visit_before_the_shift_and_one_after_midnight(box):
    box.c.con.execute("update sched_working_hours set start_time = '20:00', end_time = '03:00'")
    late = box.c.book(box.ali, "2027-01-05 01:00")
    assert box.run(f"{MONDAY} 19:00") == ["Today: 1 visit, first at 1:00 AM"]
    assert late and box.run("2027-01-05 00:30") == []


def test_who_does_not_get_it(box):
    box.c.book(box.ali, f"{MONDAY} 10:00")
    assert box.run(f"{MONDAY} 08:00", DENTAL_MORNING_MINUTES="30") == []
    for change in ("email = null", "active = 0", "takes_patients = 0"):
        box.c.con.execute("begin")
        box.c.con.execute(f"update core_staff set {change}")
        box.c.con.execute("commit")
        assert box.run(f"{MONDAY} 08:00") == [], change
        box.c.con.execute("update core_staff set email = 'hina@example.com', active = 1, takes_patients = 1")
    box.env["DENTAL_EMAIL_CLINICS"] = "7"
    assert box.run(f"{MONDAY} 08:00") == []


def test_tries_again_but_never_after_the_day_began(box):
    box.broken = True
    box.run(f"{MONDAY} 08:00")
    box.broken = False
    assert box.run(f"{MONDAY} 08:04") == []
    assert box.run(f"{MONDAY} 08:05") == ["Today: no visits booked yet"]
    box.broken = True
    start = datetime(2027, 1, 5, 8, 0)
    for n in range(5):
        box.run((start + timedelta(minutes=5 * n)).strftime("%Y-%m-%d %H:%M"))
    box.broken = False
    assert box.run("2027-01-05 08:40") == []  # five tries were enough
    assert box.run("2027-01-06 09:00") == []  # the server was off all morning


def test_two_branches_are_named(box):
    box.c._add("core_branches", clinic_id=box.c.clinic, name="DHA")
    box.c.book(box.ali, f"{MONDAY} 10:00")
    box.run(f"{MONDAY} 08:00")
    assert "Chair 1, Main Boulevard" in box.text()
