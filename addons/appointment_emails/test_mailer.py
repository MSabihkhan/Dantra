"""python -m pytest addons/appointment_emails -q      Nothing real is ever sent."""
import sys
from datetime import datetime, timedelta
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))
from fake_clinic import FakeClinic  # noqa: E402
from mailer import DEFAULTS, AppointmentMailer  # noqa: E402
from portal_link import portal_link  # noqa: E402

NOON = "2027-01-04 12:00"


class Box:
    def __init__(self, tmp_path):
        self.tmp, self.sent, self.broken = tmp_path, [], False
        self.settings, self.link = dict(DEFAULTS), "https://clinic.example/my#1.1.9.abc"
        self.time = datetime(2027, 1, 1, 10, 0)
        self.c = FakeClinic(tmp_path / "clinic.db")
        self.ali = self.c.patient("Ali Raza", "ali@example.com")
        self.start()

    def start(self):
        self.m = AppointmentMailer(self.tmp / "clinic.db", self.tmp / "mail.db", self, self.c.address_of,
                                   "noreply@example.com", lambda c, p: self.link, lambda c: self.settings, lambda: self.time)

    def text(self):
        return self.sent[-1].get_body(("plain",)).get_content()

    def send(self, message):
        if self.broken:
            raise ConnectionError
        self.sent.append(message)

    def run(self, at=None, **later):
        self.time = datetime.strptime(at, "%Y-%m-%d %H:%M") if at else self.time + timedelta(**later)
        before = len(self.sent)
        self.m.run_once()
        return [m["Subject"].split(":")[0] for m in self.sent[before:]]

    def log(self):
        return [(r["kind"], r["status"], r["reason"]) for r in self.m.own.execute("select * from emails order by id")]


@pytest.fixture
def box(tmp_path):
    return Box(tmp_path)


def test_booked_moved_cancelled(box):
    v = box.c.book(box.ali, NOON)
    assert box.run() == ["Your appointment is booked"]
    assert box.run() == []
    box.c.move(v, "2027-01-05 17:00")
    assert box.run() == ["Your appointment has changed"]
    text = box.sent[-1].get_body(("plain",)).get_content()
    assert "Was: Monday 4 January 2027, 12:00 PM" in text and "Time: 5:00 PM" in text
    box.c.status(v, "cancelled")
    assert box.run() == ["Your appointment is cancelled"]
    assert box.run(at="2027-01-04 18:00") == []  # no reminder for a cancelled visit


def test_reminder_once_at_24_hours_and_again_after_a_move(box):
    v = box.c.book(box.ali, NOON)
    box.run()
    assert box.run(at="2027-01-03 11:59") == []
    assert box.run(at="2027-01-03 12:00") == ["Reminder"]
    assert box.run(minutes=1) == []
    box.c.move(v, "2027-01-08 12:00")
    assert box.run() == ["Your appointment has changed"]
    assert box.run(at="2027-01-07 12:00") == ["Reminder"]


def test_late_booking_gets_no_second_email(box):
    box.run(at="2027-01-04 08:00")
    box.c.book(box.ali, NOON)
    assert box.run() == ["Your appointment is booked"]
    assert box.run(hours=1) == []


def test_confirmed_visit_is_still_reminded_but_confirming_sends_nothing(box):
    v = box.c.book(box.ali, NOON)
    box.run()
    box.c.status(v, "confirmed")
    assert box.run() == []
    assert box.run(at="2027-01-03 12:00") == ["Reminder"]


def test_no_consent_or_no_address(box):
    box.c.book(box.c.patient("Sara", "sara@example.com", consent=0), NOON)
    box.c.book(box.c.patient("Omar", None), "2027-01-04 13:00")
    assert box.run() == [] and box.run(at="2027-01-03 14:00") == []
    assert [r for *_, r in box.log()] == ["patient did not agree to be contacted", "no email address"]


def test_old_news_is_not_sent(box):
    v = box.c.book(box.ali, NOON)
    box.c.move(v, "2027-01-05 12:00")
    assert box.run() == ["Your appointment has changed"]
    w = box.c.book(box.ali, NOON)
    box.c.status(w, "cancelled")
    assert box.run() == ["Your appointment is cancelled"]


def test_failure_retries_then_gives_up(box):
    box.broken = True
    box.c.book(box.ali, NOON)
    box.run()
    assert box.log() == [("booked", "queued", "ConnectionError")]
    box.broken = False
    assert box.run(minutes=1) == []
    assert box.run(minutes=5) == ["Your appointment is booked"]
    box.broken = True
    box.c.book(box.ali, "2027-01-09 12:00")
    for _ in range(8):
        box.run(hours=1)
    assert box.log()[-1][1] == "failed"


def test_restart_does_not_resend_and_first_start_ignores_the_past(box, tmp_path):
    box.c.book(box.ali, NOON)
    box.run()
    box.start()
    assert box.run() == []
    (tmp_path / "new").mkdir()
    fresh = AppointmentMailer(tmp_path / "clinic.db", tmp_path / "new" / "mail.db", box, box.c.address_of,
                              "noreply@example.com", now=lambda: box.time)
    n = len(box.sent)
    fresh.run_once()
    assert len(box.sent) == n


def test_cannot_write_to_the_clinic_database(box):
    with pytest.raises(Exception, match="readonly"):
        box.m.clinic.execute("delete from sched_sessions")


def test_hostile_names_and_private_details(box):
    box.c.book(box.c.patient("<script>x</script>", "x@example.com"), NOON)
    box.c.book(box.c.patient("Bad", "x@example.com\nBcc: all@example.com"), "2027-01-04 13:00")
    box.run()
    assert len(box.sent) == 1  # the address with a line break is refused
    body = box.sent[0].get_body(("html",)).get_content()
    assert "<script>" not in body and "Tooth pain" not in box.sent[0].as_string()


def test_link_and_deadline_in_the_email(box):
    box.c.book(box.ali, NOON)
    box.run()
    assert f"See, move or cancel your appointment: {box.link}" in box.text()
    assert "online until Sunday 3 January 2027, 12:00 PM." in box.text()
    assert box.link in box.sent[-1].get_body(("html",)).get_content()


def test_email_never_offers_what_the_portal_refuses(box):
    box.c.book(box.ali, NOON)
    box.run(), box.run(at="2027-01-03 12:00")  # reminder arrives exactly at the 24-hour limit
    assert "online until" not in box.text() and "please call the clinic" in box.text()
    box.settings.update(move_mode="off", cancel_mode="request")
    box.c.book(box.ali, "2027-01-20 12:00")
    box.run()
    assert "You can cancel it online until" in box.text() and "will confirm your request" in box.text()
    box.settings["portal_enabled"] = False
    box.c.book(box.ali, "2027-01-21 12:00")
    box.run()
    assert "/my#" not in box.text() and "Please call the clinic" in box.text()


def test_reminder_time_is_a_setting(box):
    box.settings["reminder_hours"] = 48
    box.c.book(box.ali, NOON)
    box.run()
    assert box.run(at="2027-01-02 11:59") == []
    assert box.run(at="2027-01-02 12:00") == ["Reminder"]
    assert "online until Sunday 3 January 2027, 12:00 PM." in box.text()


def test_portal_link_format():
    link = portal_link("https://clinic.example/", "k" * 32, 7, 1, datetime(2027, 1, 1))
    patient, version, expires, signature = link.split("#")[1].split(".")
    assert (patient, version, len(signature)) == ("7", "1", 43) and "=" not in link
    with pytest.raises(ValueError):
        portal_link("https://clinic.example", "short", 7, 1)
