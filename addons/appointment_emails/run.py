"""Connects the emails to the real clinic system.   See README.md, "Switch it on".

python addons/appointment_emails/run.py test     sends one sample email to our own address
python addons/appointment_emails/run.py          sends the clinics' emails, checking every minute

Settings, from environment variables or the .env file in the project folder:
DENTAL_SMTP_USER       the address that sends, for example name@gmail.com
DENTAL_SMTP_PASSWORD   for Gmail an "app password", never the normal one
DENTAL_SMTP_HOST       default smtp.gmail.com
DENTAL_EMAIL_CLINICS   clinic numbers that get emails, "1,4". Others get none, so a clinic
                       that signed itself up cannot send mail in our name until we allow it.
DENTAL_MORNING_MINUTES how long before their day starts a dentist gets today's list, default 60; 0 = off
DENTAL_DB_PATH, DENTAL_PORTAL_SECRET, DENTAL_SITE_URL   the same as for the clinic system
"""
import os
import smtplib
import sqlite3
import sys
import time
from datetime import timedelta
from pathlib import Path

from mailer import DEFAULTS, AppointmentMailer, SmtpSender, pakistan_now
from morning import MorningMailer
from portal_link import portal_link
from templates import render

ROOT = Path(__file__).resolve().parents[2]
DEMO_MARK = 0x44454D4F  # app/core/database.py
OURS = "DENTAL_"


def read_env(path=ROOT / ".env"):
    """The .env file, only our own names; real environment variables win."""
    found = {}
    if path.exists():
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            name, equals, value = line.strip().partition("=")
            if equals and name.startswith(OURS):
                found[name] = value.strip().strip("\"'")
    return found | {k: v for k, v in os.environ.items() if k.startswith(OURS)}


def make_sender(env):
    user, password = env.get("DENTAL_SMTP_USER"), env.get("DENTAL_SMTP_PASSWORD", "").replace(" ", "")
    if not user or not password:
        raise SystemExit("Set DENTAL_SMTP_USER and DENTAL_SMTP_PASSWORD in the .env file first.")
    return SmtpSender(env.get("DENTAL_SMTP_HOST") or "smtp.gmail.com", user, password)


class ClinicReader:
    """What the mailer needs to know, read from the clinic database and never written."""

    def __init__(self, db, clinics, secret=None, site=None):
        self.clinics, self.secret, self.site = clinics, secret, site
        self.con = sqlite3.connect(Path(db).resolve().as_uri() + "?mode=ro", uri=True)
        self.con.row_factory = sqlite3.Row
        if self.con.execute("pragma application_id").fetchone()[0] == DEMO_MARK:
            raise SystemExit("This is the sample clinic. Its patients are made up, so no emails are sent.")

    def _row(self, sql, *values):
        return self.con.execute(sql, values).fetchone()

    def address_of(self, clinic_id, patient_id):
        if clinic_id in self.clinics:
            return self._row("select email from patient_patients where clinic_id = ? and id = ?", clinic_id, patient_id)["email"]

    def settings_of(self, clinic_id):
        row = self._row("select * from portal_settings where clinic_id = ?", clinic_id)
        return {name: row[name] for name in DEFAULTS}

    def link_of(self, clinic_id, patient_id):
        """No link without the secret and a public address: a patient's phone could not open it."""
        if self.secret and self.site:
            row = self._row("select version from portal_links where clinic_id = ? and patient_id = ?", clinic_id, patient_id)
            return portal_link(self.site, self.secret, patient_id, row["version"] if row else 1)


def chosen_clinics(env):
    return {int(n) for n in env.get("DENTAL_EMAIL_CLINICS", "").replace(",", " ").split()}


def connect(env, sender):
    clinics = chosen_clinics(env)
    if not clinics:
        raise SystemExit("Set DENTAL_EMAIL_CLINICS to the clinic numbers that should get emails, for example 1,4.\n"
                         "python -m app.cli clinics   shows the numbers.")
    db = ROOT / (env.get("DENTAL_DB_PATH") or "db/dental.db")
    if not db.exists():
        raise SystemExit(f"There is no database at {db}.")
    reader = ClinicReader(db, clinics, env.get("DENTAL_PORTAL_SECRET"), env.get("DENTAL_SITE_URL"))
    return AppointmentMailer(db, db.with_name("emails.db"), sender, reader.address_of, sender.user,
                             reader.link_of, reader.settings_of)


def connect_morning(env, mailer):
    return MorningMailer(mailer.clinic, mailer.own, mailer.sender, chosen_clinics(env), mailer.from_address, mailer.now,
                         env.get("DENTAL_SITE_URL"), int(env.get("DENTAL_MORNING_MINUTES") or 60))


def sample(to):
    now = pakistan_now()
    visit = {"clinic": "Dantra test clinic", "branch": "Main branch", "address": None, "phone": "0300 0000000",
             "dentist": "Dr Test", "patient": "Test Patient", "starts_at": (now + timedelta(days=3)).strftime("%Y-%m-%d 17:30")}
    return render("booked", visit, to, to, DEFAULTS, now)


def main(args):
    env = read_env()
    sender = make_sender(env)
    mailer = None if args == ["test"] else connect(env, sender)
    try:
        if mailer is None:
            sender.send(sample(sender.user))
            return print(f"Sent. Look in the inbox of {sender.user}, and in Spam.")
        sender.check()
    except smtplib.SMTPAuthenticationError:
        raise SystemExit("The email service refused the login. For Gmail use an app password (16 letters), "
                         "not the normal password.") from None
    except OSError as error:
        raise SystemExit(f"Could not reach the email service: {error}") from None
    morning = connect_morning(env, mailer)
    print("Emails are on. Stop with Ctrl+C.")
    while True:
        try:
            mailer.run_once()
            if morning.ahead:
                morning.run_once()
        except sqlite3.OperationalError as error:  # the clinic system was saving just then
            print(f"Trying again in a minute: {error}")
        time.sleep(60)


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except KeyboardInterrupt:
        pass
