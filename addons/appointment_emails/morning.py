"""The dentist's morning email: today's visits, sent 1 hour before their day starts (DENTAL_MORNING_MINUTES).

Goes to active staff who see patients and have an email address in Settings > Staff. Nothing is sent on a day off.
Phone numbers, complaints and what a medical alert says stay in the app: email is less private.
"""
from datetime import datetime, timedelta
from email.message import EmailMessage
from email.utils import formataddr
from html import escape

from templates import when

FMT = "%Y-%m-%d %H:%M"
MAX_TRIES = 5

SCHEMA = """
create table if not exists mornings (
  staff_id integer not null,
  day      text not null,
  status   text not null default 'queued' check (status in ('queued','sent','failed')),
  reason   text,
  tries    integer not null default 0,
  next_try text not null,
  sent_at  text,
  primary key (staff_id, day)          -- one email a day, never two
) strict;
"""

DENTISTS = """
select s.id, s.clinic_id, s.full_name, s.email, c.name as clinic,
       (select count(*) from core_branches b where b.clinic_id = c.id) as branches
from core_staff s join core_clinics c on c.id = s.clinic_id
where s.active = 1 and s.takes_patients = 1 and s.email is not null
"""
SHIFTS = """
select branch_id, start_time, end_time from sched_working_hours
where dentist_id = ? and weekday = ? and valid_from <= ? and (valid_to is null or valid_to >= ?)
"""
TIME_OFF = """
select branch_id, starts_at, ends_at from sched_time_off
where clinic_id = ? and chair_id is null and (dentist_id is null or dentist_id = ?) and ends_at > ? and starts_at < ?
order by starts_at
"""
VISITS = """
select v.starts_at, v.ends_at, v.patient, v.kind, v.treatments, v.chair, v.status, v.medical_alerts, b.name as branch
from sched_visits v join core_branches b on b.id = v.branch_id
where v.dentist_id = ? and v.status not in ('cancelled','no_show') and v.starts_at >= ? and v.starts_at < ?
order by v.starts_at
"""


def plural(n, word):
    return f"{n} {word}{'' if n == 1 else 's'}"


def render(dentist, day, visits, sender, link=None):
    date = when(f"{day} 00:00")[0]
    unsure = sum(v["status"] == "booked" for v in visits)
    if visits:
        first, end = when(visits[0]["starts_at"])[1], when(max(v["ends_at"] for v in visits))[1]
        subject = f"Today: {plural(len(visits), 'visit')}, first at {first}"
        facts = [f"{plural(len(visits), 'visit')}, from {first} to {end}."]
        if unsure:
            facts.append(f"{unsure} not confirmed yet.")
    else:
        subject = "Today: no visits booked yet"
        facts = ["No visits are booked for you yet. New bookings show in the app at once."]
    rows = []
    for v in visits:
        notes = [v["chair"]]
        if dentist["branches"] > 1:
            notes.append(v["branch"])
        if v["status"] == "booked":
            notes.append("not confirmed")
        if v["medical_alerts"]:
            notes.append("medical alert, see the app")
        rows.append((when(v["starts_at"])[1], v["patient"], v["treatments"] or v["kind"].capitalize(), ", ".join(notes)))
    ending = "Patient details are private, please do not forward this email. To stop it, remove your email address in Settings, Staff."

    m = EmailMessage()
    m["Subject"] = subject
    m["From"] = formataddr((dentist["clinic"], sender))
    m["To"] = dentist["email"]
    m.set_content("\n".join([f"Good morning {dentist['full_name']},", "", date, " ".join(facts), "",
                             *(f"{time}  {patient}: {what} ({notes})" for time, patient, what, notes in rows),
                             *([""] if rows else []), *([f"Open today's list: {link}", ""] if link else []), ending]))
    cells = "".join(
        '<tr><td style="padding:12px 14px 12px 0;border-top:1px solid #e3e5ea;vertical-align:top;white-space:nowrap;'
        f'font-weight:700">{time}</td><td style="padding:12px 0;border-top:1px solid #e3e5ea"><b>{escape(patient)}</b><br>'
        f'{escape(what)}<br><span style="font-size:14px;color:#5b6b6f">{escape(notes)}</span></td></tr>'
        for time, patient, what, notes in rows)
    m.add_alternative(
        '<div style="max-width:480px;margin:auto;padding:24px;font:16px/1.5 Arial,sans-serif;color:#17282c">'
        f'<p style="margin:0 0 16px;color:#2447d8;font-weight:700">{escape(dentist["clinic"])}</p>'
        f'<h1 style="font-size:20px;margin:0 0 4px">Good morning {escape(dentist["full_name"])}</h1>'
        f'<p style="margin:0 0 16px">{date}<br>{" ".join(facts)}</p>'
        + (f'<table style="border-collapse:collapse;width:100%">{cells}</table>' if rows else "")
        + (f'<p style="margin:20px 0"><a href="{escape(link)}" style="display:inline-block;padding:13px 22px;'
           'border-radius:8px;background:#2447d8;color:#ffffff;font-weight:700;text-decoration:none">'
           "Open today's list</a></p>" if link else "")
        + f'<p style="font-size:13px;color:#5b6b6f">{ending}</p></div>', subtype="html")
    return m


class MorningMailer:
    def __init__(self, clinic, own, sender, clinics, from_address, now, link=None, minutes=60):
        """clinic and own are the open connections of AppointmentMailer; clinics are the clinic numbers that get emails."""
        self.clinic, self.own, self.sender, self.clinics = clinic, own, sender, clinics
        self.from_address, self.now, self.link, self.ahead = from_address, now, link, timedelta(minutes=minutes)
        own.executescript(SCHEMA)

    def run_once(self):
        now = self.now()
        for dentist in self.clinic.execute(DENTISTS).fetchall():
            if dentist["clinic_id"] in self.clinics:
                self._one(dentist, now)

    def _one(self, dentist, now):
        day = f"{now:%Y-%m-%d}"
        # A day runs from 5 AM to 5 AM, so a Ramadan visit at 1 AM belongs to the evening before.
        visits = self.clinic.execute(VISITS, (dentist["id"], f"{day} 05:00", f"{now + timedelta(days=1):%Y-%m-%d} 05:00")).fetchall()
        starts = self._shift_starts(dentist, now, day) + [v["starts_at"] for v in visits]
        if not starts:
            return
        first = datetime.strptime(min(starts), FMT)
        if not first - self.ahead <= now < first:  # too early, or the day has begun and the news is old
            return
        self.own.execute("insert or ignore into mornings (staff_id, day, next_try) values (?,?,?)", (dentist["id"], day, now.strftime(FMT)))
        row = self.own.execute("select * from mornings where staff_id = ? and day = ?", (dentist["id"], day)).fetchone()
        if row["status"] != "queued" or row["next_try"] > now.strftime(FMT):
            return
        try:
            self.sender.send(render(dentist, day, visits, self.from_address, self.link))
        except Exception as e:  # one bad address must not stop the other dentists
            tries = row["tries"] + 1
            self._save(row, "failed" if tries >= MAX_TRIES else "queued", type(e).__name__, tries,
                       (now + timedelta(minutes=5)).strftime(FMT), None)
        else:
            self._save(row, "sent", None, row["tries"], row["next_try"], now.strftime(FMT))

    def _shift_starts(self, dentist, now, day):
        """When today's shifts really begin, after leave and holidays."""
        starts = []
        for shift in self.clinic.execute(SHIFTS, (dentist["id"], now.isoweekday(), day, day)).fetchall():
            start, end = f"{day} {shift['start_time']}", f"{day} {shift['end_time']}"
            if end <= start:
                end = f"{now + timedelta(days=1):%Y-%m-%d} {shift['end_time']}"
            for off in self.clinic.execute(TIME_OFF, (dentist["clinic_id"], dentist["id"], start, end)).fetchall():
                if off["branch_id"] in (None, shift["branch_id"]) and off["starts_at"] <= start:
                    start = max(start, off["ends_at"])
            if start < end:
                starts.append(start)
        return starts

    def _save(self, row, status, reason, tries, next_try, sent_at):
        self.own.execute("update mornings set status = ?, reason = ?, tries = ?, next_try = ?, sent_at = ? where staff_id = ? and day = ?",
                         (status, reason, tries, next_try, sent_at, row["staff_id"], row["day"]))
