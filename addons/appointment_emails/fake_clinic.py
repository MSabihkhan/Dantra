"""A made-up clinic built with the real tables and rules. Used by the demo and the tests."""
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "db"))
from db import build  # noqa: E402


class FakeClinic:
    def __init__(self, path):
        self.con = build(path)
        add = self._add
        self.clinic = add("core_clinics", name="Gulberg Smile Studio")
        self.branch = add("core_branches", clinic_id=self.clinic, name="Main Boulevard",
                          address="Gulberg III, Lahore", phone="+924235870416")
        self.dentist = add("core_staff", clinic_id=self.clinic, full_name="Dr Hina Qureshi", role="dentist",
                           takes_patients=1)
        self.chair = add("sched_chairs", clinic_id=self.clinic, branch_id=self.branch, name="Chair 1")
        for day in range(1, 8):
            add("sched_working_hours", clinic_id=self.clinic, branch_id=self.branch, dentist_id=self.dentist,
                weekday=day, start_time="09:00", end_time="21:00", valid_from="2020-01-01")
        self.emails, self.count = {}, 0

    def _add(self, table, **row):
        return self.con.execute(f"insert into {table} ({','.join(row)}) values ({','.join('?' * len(row))}) "
                                "returning id", list(row.values())).fetchone()[0]

    def patient(self, name, email, consent=1):
        self.count += 1
        pid = self._add("patient_patients", clinic_id=self.clinic, patient_no=self.count, full_name=name,
                        phone="+923214450917", contact_consent=consent)
        self.emails[(self.clinic, pid)] = email
        return pid

    def address_of(self, clinic_id, patient_id):
        return self.emails.get((clinic_id, patient_id))

    def book(self, patient, start):
        return self._add("sched_sessions", clinic_id=self.clinic, branch_id=self.branch, patient_id=patient,
                         dentist_id=self.dentist, chair_id=self.chair, kind="checkup", complaint="Tooth pain",
                         starts_at=start, ends_at=self._end(start))

    def move(self, visit, start):
        self.con.execute("update sched_sessions set starts_at = ?, ends_at = ?, status = 'booked' where id = ?",
                         (start, self._end(start), visit))

    def status(self, visit, value):
        self.con.execute("update sched_sessions set status = ? where id = ?", (value, visit))

    @staticmethod
    def _end(start):
        t = datetime.strptime(start, "%Y-%m-%d %H:%M")
        return t.replace(minute=t.minute + 30 if t.minute < 30 else 59).strftime("%Y-%m-%d %H:%M")
