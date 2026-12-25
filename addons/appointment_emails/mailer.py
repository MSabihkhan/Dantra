"""Appointment emails: booked, moved, cancelled, and a reminder before the visit (24 hours unless set).

A listener beside the clinic system. It opens the clinic database READ-ONLY and keeps its
own small database (which events it has seen, what it sent). Removing it changes nothing.
Call run_once() every minute.
"""
import json
import smtplib
import sqlite3
import ssl
from datetime import datetime, timedelta, timezone
from pathlib import Path

from templates import render

KINDS = {"appointment.booked": "booked", "appointment.rescheduled": "moved",
         "appointment.cancelled": "cancelled"}
MAX_TRIES = 5
# Per clinic; the portal's own settings once connected (docs/api-contract.md, "Patient portal").
DEFAULTS = {"portal_enabled": True, "move_mode": "self", "cancel_mode": "self",
            "change_cutoff_hours": 24, "reminder_hours": 24}
FMT = "%Y-%m-%d %H:%M"

SCHEMA = """
create table if not exists cursor (id integer primary key check (id = 1), last_event integer not null);
create table if not exists emails (
  id        integer primary key,
  key       text not null unique,      -- the same event or reminder can never be queued twice
  kind      text not null,
  visit_id  integer not null,
  starts_at text not null,
  status    text not null default 'queued' check (status in ('queued','sent','skipped','failed')),
  reason    text,
  tries     integer not null default 0,
  next_try  text not null,
  sent_at   text
) strict;
"""

VISIT = """
select s.id, s.clinic_id, s.patient_id, s.starts_at, s.status, p.full_name as patient, p.contact_consent,
       d.full_name as dentist, c.name as clinic, b.name as branch, b.address, b.phone
from sched_sessions s
join patient_patients p on p.id = s.patient_id
join core_staff d on d.id = s.dentist_id
join core_clinics c on c.id = s.clinic_id
join core_branches b on b.id = s.branch_id
"""


def pakistan_now():
    return datetime.now(timezone(timedelta(hours=5))).replace(tzinfo=None)


class SmtpSender:
    """Any email provider that offers SMTP."""
    def __init__(self, host, user, password, port=587):
        self.host, self.port, self.user, self.password = host, port, user, password

    def send(self, message):
        self._logged_in(lambda s: s.send_message(message))

    def check(self):
        """Only logs in, to find a wrong password before any patient's email fails."""
        self._logged_in(lambda s: None)

    def _logged_in(self, work):
        with smtplib.SMTP(self.host, self.port, timeout=20) as s:
            s.starttls(context=ssl.create_default_context())
            s.login(self.user, self.password)
            work(s)


class AppointmentMailer:
    def __init__(self, clinic_db, own_db, sender, address_of, from_address,
                 link_of=lambda clinic_id, patient_id: None, settings_of=lambda clinic_id: DEFAULTS,
                 now=pakistan_now):
        """address_of and link_of take (clinic_id, patient_id); settings_of takes (clinic_id)."""
        self.link_of, self.settings_of = link_of, settings_of
        self.clinic = sqlite3.connect(Path(clinic_db).resolve().as_uri() + "?mode=ro", uri=True)
        self.clinic.row_factory = sqlite3.Row
        self.own = sqlite3.connect(own_db, isolation_level=None)
        self.own.row_factory = sqlite3.Row
        self.own.executescript(SCHEMA)
        self.sender, self.address_of, self.from_address, self.now = sender, address_of, from_address, now
        # First start: begin after the existing events, so old bookings are not emailed.
        latest = self.clinic.execute("select coalesce(max(id), 0) from platform_outbox_events").fetchone()[0]
        self.own.execute("insert or ignore into cursor values (1, ?)", (latest,))

    def run_once(self):
        self._collect_events()
        self._collect_reminders()
        self._deliver()

    def _queue(self, key, kind, visit_id, starts_at):
        self.own.execute("insert or ignore into emails (key, kind, visit_id, starts_at, next_try) "
                         "values (?,?,?,?,?)", (key, kind, visit_id, starts_at, self.now().strftime(FMT)))

    def _collect_events(self):
        last = self.own.execute("select last_event from cursor").fetchone()[0]
        rows = self.clinic.execute("select id, event, payload from platform_outbox_events "
                                   "where id > ? order by id", (last,)).fetchall()
        for r in rows:
            if r["event"] in KINDS:
                p = json.loads(r["payload"])
                self._queue(f"event:{r['id']}", KINDS[r["event"]], p["session_id"], p["starts_at"])
            self.own.execute("update cursor set last_event = ?", (r["id"],))

    def _collect_reminders(self):
        for (clinic,) in self.clinic.execute("select id from core_clinics").fetchall():
            self._collect_clinic_reminders(clinic, timedelta(hours=self.settings_of(clinic)["reminder_hours"]))

    def _collect_clinic_reminders(self, clinic, ahead):
        now = self.now()
        for v in self.clinic.execute(
                VISIT + "where s.clinic_id = ? and s.status in ('booked','confirmed') "
                        "and s.starts_at > ? and s.starts_at <= ?",
                (clinic, now.strftime(FMT), (now + ahead).strftime(FMT))).fetchall():
            # Booked or moved after the reminder time: that email already did this job.
            due = (datetime.strptime(v["starts_at"], FMT) - ahead).strftime(FMT)
            told = self.own.execute(
                "select 1 from emails where visit_id = ? and starts_at = ? and kind in ('booked','moved') "
                "and (status = 'queued' or (status = 'sent' and sent_at > ?))",
                (v["id"], v["starts_at"], due)).fetchone()
            if not told and v["contact_consent"] and self.address_of(v["clinic_id"], v["patient_id"]):
                self._queue(f"reminder:{v['id']}:{v['starts_at']}", "reminder", v["id"], v["starts_at"])

    def _why_not(self, mail, visit, address):
        """Checked at sending time, so a delayed email never carries old news."""
        if visit is None:
            return "visit no longer exists"
        if not visit["contact_consent"]:
            return "patient did not agree to be contacted"
        if not address:
            return "no email address"
        if visit["starts_at"] <= self.now().strftime(FMT):
            return "visit time has passed"
        if mail["starts_at"] != visit["starts_at"]:
            return "visit was moved again; the newer email covers it"
        if mail["kind"] != "cancelled" and visit["status"] not in ("booked", "confirmed"):
            return f"visit is already {visit['status']}"

    def _deliver(self):
        now = self.now()
        for mail in self.own.execute("select * from emails where status = 'queued' and next_try <= ? order by id",
                                     (now.strftime(FMT),)).fetchall():
            visit = self.clinic.execute(VISIT + "where s.id = ?", (mail["visit_id"],)).fetchone()
            address = visit and self.address_of(visit["clinic_id"], visit["patient_id"])
            if reason := self._why_not(mail, visit, address):
                self._mark(mail, "skipped", reason)
                continue
            told = self.own.execute("select starts_at from emails where visit_id = ? and status = 'sent' "
                                    "order by id desc limit 1", (mail["visit_id"],)).fetchone()
            try:
                settings = self.settings_of(visit["clinic_id"])
                link = settings["portal_enabled"] and self.link_of(visit["clinic_id"], visit["patient_id"])
                self.sender.send(render(mail["kind"], visit, address, self.from_address, settings, now,
                                        link, told and told["starts_at"]))
            except Exception as e:  # one bad address or a dead connection must not stop the others
                tries = mail["tries"] + 1
                wait = now + timedelta(minutes=5 * 2 ** (tries - 1))  # 5, 10, 20, 40 minutes
                self.own.execute("update emails set tries = ?, next_try = ?, status = ?, reason = ? where id = ?",
                                 (tries, wait.strftime(FMT), "failed" if tries >= MAX_TRIES else "queued",
                                  type(e).__name__, mail["id"]))
            else:
                self._mark(mail, "sent", None)

    def _mark(self, mail, status, reason):
        self.own.execute("update emails set status = ?, reason = ?, sent_at = ? where id = ?",
                         (status, reason, self.now().strftime(FMT) if status == "sent" else None, mail["id"]))
