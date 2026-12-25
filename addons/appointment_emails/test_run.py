"""The connection to the real system, with a pretend mail service."""
import smtplib
import sys
from pathlib import Path

import pytest

sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).resolve().parents[2])]
import run  # noqa: E402
from fake_clinic import FakeClinic  # noqa: E402

from app.modules.portal.links import read_token  # noqa: E402

SECRET = "test-secret-test-secret-test-secret"


class Outbox:
    user = "us@example.com"

    def __init__(self):
        self.sent = []

    def send(self, message):
        self.sent.append(message)


@pytest.fixture
def clinic(tmp_path):
    return FakeClinic(tmp_path / "real.db")


def start(tmp_path, **env):
    box = Outbox()
    return box, run.connect({"DENTAL_DB_PATH": str(tmp_path / "real.db"), "DENTAL_EMAIL_CLINICS": "1",
                             "DENTAL_PORTAL_SECRET": SECRET, "DENTAL_SITE_URL": "https://app.test"} | env, box)


def patient(clinic, email="ali@example.com"):
    pid = clinic.patient("Ali", email)
    clinic.con.execute("update patient_patients set email = ? where id = ?", (email, pid))
    return pid


def body(message):
    return message.get_body(("plain",)).get_content()


def test_a_booking_is_emailed_with_a_link_the_app_accepts(clinic, tmp_path):
    pid = patient(clinic)
    box, mailer = start(tmp_path)
    clinic.con.execute("insert into portal_links values (?, ?, 3)", (clinic.clinic, pid))
    clinic.book(pid, "2099-01-05 17:30")
    mailer.run_once()
    message, = box.sent
    assert (message["To"], "us@example.com" in message["From"]) == ("ali@example.com", True)
    token = body(message).split("https://app.test/my#")[1].split()[0]
    assert read_token(SECRET, token, 0) == (pid, 3)
    mailer.run_once()
    assert len(box.sent) == 1


def test_only_the_clinics_we_chose_get_emails(clinic, tmp_path):
    pid = patient(clinic)
    box, mailer = start(tmp_path, DENTAL_EMAIL_CLINICS="7, 8")
    clinic.book(pid, "2099-01-05 17:30")
    mailer.run_once()
    assert box.sent == []


def test_no_link_until_the_system_has_a_public_address(clinic, tmp_path):
    pid = patient(clinic)
    box, mailer = start(tmp_path, DENTAL_SITE_URL="")
    clinic.book(pid, "2099-01-05 17:30")
    mailer.run_once()
    assert "/my#" not in body(box.sent[0]) and "call the clinic" in body(box.sent[0])


def test_the_clinics_own_settings_count(clinic, tmp_path):
    clinic.con.execute("update portal_settings set reminder_hours = 72, portal_enabled = 0")
    _, mailer = start(tmp_path)
    settings = mailer.settings_of(clinic.clinic)
    assert (settings["reminder_hours"], settings["portal_enabled"]) == (72, 0)


def test_refuses_to_start_without_what_it_needs(clinic, tmp_path):
    for env in ({"DENTAL_EMAIL_CLINICS": ""}, {"DENTAL_DB_PATH": str(tmp_path / "none.db")}):
        with pytest.raises(SystemExit):
            start(tmp_path, **env)
    clinic.con.execute(f"pragma application_id = {run.DEMO_MARK}")
    with pytest.raises(SystemExit, match="sample clinic"):
        start(tmp_path)
    with pytest.raises(SystemExit, match="DENTAL_SMTP_PASSWORD"):
        run.make_sender({"DENTAL_SMTP_USER": "a@b.c", "DENTAL_SMTP_PASSWORD": ""})


def test_env_file(tmp_path, monkeypatch):
    file = tmp_path / ".env"
    file.write_text('# note\nOTHER_KEY=secret\nDENTAL_SMTP_USER=a@b.c\nDENTAL_SMTP_PASSWORD="abcd efgh"\n')
    monkeypatch.setenv("DENTAL_SMTP_USER", "wins@b.c")
    env = run.read_env(file)
    assert "OTHER_KEY" not in env
    sender = run.make_sender(env)
    assert (sender.user, sender.password, sender.host) == ("wins@b.c", "abcdefgh", "smtp.gmail.com")


def test_a_refused_login_is_explained_and_never_shows_the_password(monkeypatch):
    class Refuses:
        def __init__(self, *a, **k): pass
        def __enter__(self): return self
        def __exit__(self, *a): pass
        def starttls(self, **k): pass
        def login(self, *a): raise smtplib.SMTPAuthenticationError(535, b"no")
    monkeypatch.setattr(smtplib, "SMTP", Refuses)
    monkeypatch.setattr(run, "read_env", lambda: {"DENTAL_SMTP_USER": "a@b.c", "DENTAL_SMTP_PASSWORD": "hunter2hunter2"})
    with pytest.raises(SystemExit, match="app password") as stop:
        run.main(["test"])
    assert "hunter2" not in str(stop.value)
