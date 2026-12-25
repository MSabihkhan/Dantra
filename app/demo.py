"""Sample data for trying the app. Everything goes through the services, so the normal rules hold."""
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path

from app.core import config
from app.core.config import Settings
from app.core.database import DEMO_MARK, DEMO_PORTAL_SECRET, Database
from app.core.errors import AppError
from app.core.permissions import Principal
from app.modules.billing.service import BillingService
from app.modules.catalog.service import CatalogService
from app.modules.clinic.service import ClinicService
from app.modules.clinical.service import ClinicalService
from app.modules.followups.service import FollowupService
from app.modules.patients.service import PatientService
from app.modules.portal.service import PortalAccessService, PortalService
from app.modules.scheduling.service import SchedulingService

PASSWORD = "demo-pass-2026"

PATIENTS = [
    ("Muhammad Usman", "male", None), ("Ayesha Siddiqui", "female", "Penicillin allergy"),
    ("Bilal Ahmed", "male", None), ("Fatima Noor", "female", None), ("Imran Qureshi", "male", "Diabetes"),
    ("Sana Malik", "female", None), ("Hamza Tariq", "male", None), ("Zainab Hussain", "female", "Pregnant, 5 months"),
    ("Kamran Akhtar", "male", "Blood thinner (warfarin)"), ("Rabia Aslam", "female", None),
    ("Omar Farooq", "male", None), ("Hira Shah", "female", None), ("Asad Mehmood", "male", "High blood pressure"),
    ("Mahnoor Iqbal", "female", None), ("Tahir Javed", "male", None), ("Nadia Rehman", "female", "Asthma"),
    ("Faisal Butt", "male", None), ("Amna Khalid", "female", None), ("Shahid Nawaz", "male", "Heart stent, 2024"),
    ("Kiran Yousaf", "female", None), ("Danish Raza", "male", None), ("Saima Pervaiz", "female", None),
    ("Waleed Anwar", "male", None), ("Bushra Latif", "female", "Hepatitis C, treated"), ("Junaid Saleem", "male", None),
]
AREAS = ["Johar Town", "Model Town", "Gulberg III", "DHA Phase 5", "Iqbal Town", "Wapda Town"]
PROCEDURES = [  # name, price, sessions, minutes, follow-up days
    ("Scaling and polishing", 5000, 1, 45, 180), ("Composite filling", 6000, 1, 45, None),
    ("Root canal", 22000, 3, 60, 30), ("Zirconia crown", 28000, 2, 60, 180), ("Tooth extraction", 4000, 1, 30, 7),
    ("Teeth whitening", 25000, 1, 60, None), ("Braces adjustment", 3500, 1, 30, 30),
]
# complaint, tooth, finding, procedure, what the dentist wrote
CASES = [
    ("Pain on the lower left when drinking cold water", "36", "caries", "Root canal", "Deep caries 36, needs root canal."),
    ("Bleeding gums", None, None, "Scaling and polishing", "Heavy calculus. Scaling advised."),
    ("Broken filling", "26", "fracture", "Composite filling", "Old filling lost on 26. Replace with composite."),
    ("Wisdom tooth pain", "48", "caries", "Tooth extraction", "48 not restorable. Extraction advised."),
    ("Tooth broke while eating", "46", "root_canal", "Zirconia crown", "46 already root treated. Crown advised."),
    ("Wants whiter teeth", None, None, "Teeth whitening", "No active decay. Whitening is fine."),
]


def build_demo(path: Path, site_url: str) -> str:
    """Returns one patient's portal link."""
    _remove_old_demo(path)
    database = Database(path)
    database.create_if_missing()
    with closing(database.connect()) as con:
        con.execute(f"pragma application_id = {DEMO_MARK}")
        return _Demo(con).fill(site_url)


def _remove_old_demo(path: Path) -> None:
    if not path.exists():
        return
    try:
        is_demo = Database(path).is_demo()
    except sqlite3.DatabaseError:
        is_demo = False
    if not is_demo:
        raise SystemExit(f"{path} is not a demo database, so it was left alone.")
    try:
        for suffix in ("", "-wal", "-shm"):
            Path(f"{path}{suffix}").unlink(missing_ok=True)
    except PermissionError:
        raise SystemExit("The demo database is in use. Stop the server first.") from None


class _Demo:
    def __init__(self, con: sqlite3.Connection):
        self.con, self.settings = con, Settings(portal_secret=DEMO_PORTAL_SECRET)
        self.now = config.now()
        self.today = self.now.replace(hour=0, minute=0, second=0, microsecond=0)

    def _service(self, kind, who: Principal, when: datetime | None = None):
        service = kind(self.con, who, self.settings)
        if when:
            service.now = lambda: when
        return service

    def fill(self, site_url: str) -> str:
        self._clinic()
        self._patients()
        self._past_days()
        self._around_today()
        self._money_and_calls()
        return self._portal(site_url)

    def _clinic(self) -> None:
        self.owner = ClinicService.create_clinic(
            self.con, "Demo Dental Care", "Johar Town", "Dr Sadia Karim", "owner", PASSWORD)
        clinic = self._service(ClinicService, self.owner)
        self.branch = clinic.branches()[0]["id"]
        clinic.update_branch(self.branch, {"address": "Main Boulevard, Johar Town, Lahore", "phone": "042 35761234"})

        def staff(name, phone, role, takes_patients, username):
            row = clinic.add_staff(name, phone, role, takes_patients, username, PASSWORD, must_change=False)
            return Principal(staff_id=row["id"], clinic_id=self.owner.clinic_id, role=role)

        self.dentist = staff("Dr Hassan Raza", "+923214567890", "dentist", True, "dentist")
        self.desk = staff("Maryam Bibi", "+923334567891", "receptionist", False, "desk")
        self.dentists = [self.owner, self.dentist]
        self.chairs = [clinic.add_chair(self.branch, f"Chair {n}")["id"] for n in (1, 2, 3)]
        start = (self.today - timedelta(days=60)).strftime("%Y-%m-%d")
        shifts = [{"weekday": d, "start_time": a, "end_time": b} for d in range(1, 8)
                  for a, b in ([("10:00", "13:00"), ("14:30", "22:00")] if d == 5 else [("10:00", "22:00")])]
        for dentist in self.dentists:
            clinic.replace_hours(dentist.staff_id, self.branch, start, shifts)
        catalog = self._service(CatalogService, self.owner)
        self.procedures = {name: catalog.add({
            "name": name, "default_price": price, "default_sessions": sessions, "default_minutes": minutes,
            "follow_up_days": days, "active": True})["id"] for name, price, sessions, minutes, days in PROCEDURES}

    def _patients(self) -> None:
        patients = self._service(PatientService, self.desk)
        self.patients = [patients.register({
            "full_name": name, "phone": f"+9230{i % 5}{4120000 + i * 7919}", "gender": gender,
            "email": f"{name.lower().replace(' ', '.')}@example.com" if i % 3 else None,
            "date_of_birth": f"{1960 + i * 2}-{i % 12 + 1:02}-15", "address": f"{AREAS[i % 6]}, Lahore",
            "medical_alerts": alerts, "contact_consent": i % 6 != 5})["id"]
            for i, (name, gender, alerts) in enumerate(PATIENTS)]

    # ----- Small steps the days are built from -----
    def _book(self, when: datetime, minutes: int, patient: int, dentist: Principal, chair: int, **what) -> int | None:
        end = when + timedelta(minutes=minutes)
        try:
            return self._service(SchedulingService, self.desk).book(**{
                "branch_id": self.branch, "patient_id": patient, "dentist_id": dentist.staff_id, "chair_id": chair,
                "starts_at": f"{when:%Y-%m-%d %H:%M}", "ends_at": f"{end:%Y-%m-%d %H:%M}", "source": "phone",
                "complaint": None, "job_ids": None, "override_reason": None} | what)["id"]
        except AppError as refused:
            if refused.status_code != 409:
                raise
            return None  # the slot is taken or closed: the demo simply has one visit less

    def _status(self, visit: int, *statuses: str) -> None:
        for status in statuses:
            self._service(SchedulingService, self.desk).set_status(visit, status)

    def _finished_checkup(self, when: datetime, patient: int, dentist: Principal, chair: int, case) -> int | None:
        """Books, completes and charts a checkup; returns the assigned treatment."""
        complaint, tooth, finding, procedure, notes = case
        visit = self._book(when, 30, patient, dentist, chair, kind="checkup", complaint=complaint)
        if visit is None:
            return None
        self._status(visit, "arrived", "completed")
        self._service(SchedulingService, dentist).save_notes(visit, notes)
        if tooth:
            self._service(PatientService, dentist).add_finding(
                patient, {"tooth": tooth, "surface": "O", "condition": finding, "note": None})
        return self._service(ClinicalService, self.desk).prescribe(
            patient, self.procedures[procedure], tooth, dentist.staff_id, 0, visit, None)["id"]

    def _pay(self, job: int, amount: int, method: str, when: datetime) -> None:
        self._service(BillingService, self.desk, when).take_payment(
            self.branch, method, "TX-48213" if method != "cash" else None, [{"job_id": job, "amount": amount}])

    # ----- The story -----
    def _past_days(self) -> None:
        """Patients 1-16 had a checkup in the last three weeks; most have started treatment and paid something."""
        self.jobs = {}
        for i, patient in enumerate(self.patients[:16]):
            dentist, chair = self.dentists[i % 2], self.chairs[i % 2]
            day = self.today - timedelta(days=20 - i)
            job = self._finished_checkup(day + timedelta(hours=15 + i % 3), patient, dentist, chair, CASES[i % 6])
            if job is None:
                continue
            self.jobs[patient] = job
            clinical = self._service(ClinicalService, dentist)
            details = next(j for j in clinical.patient_jobs(patient) if j["id"] == job)
            treated_on = day + timedelta(days=2, hours=19)
            visit = treated_on < self.today and self._book(
                treated_on, details["minutes"], patient, dentist, self.chairs[2], kind="treatment", job_ids=[job])
            if not visit:
                continue
            if i % 7 == 6:
                self._status(visit, "no_show")
                continue
            self._status(visit, "confirmed", "arrived", "completed")
            self._service(SchedulingService, dentist).save_notes(visit, "Treatment went well. No complications.")
            price = details["agreed_price"]
            method = ("cash", "mobile_wallet", "cash", "card")[i % 4]
            self._pay(job, price if i % 3 else price // 2, method, treated_on + timedelta(hours=1))
            if details["planned_sessions"] == 1:
                clinical.complete(job)

    def _around_today(self) -> None:
        clinical = self._service(ClinicalService, self.desk)
        waiting = [p for p, job in self.jobs.items()
                   if any(j["id"] == job and j["status"] == "open" for j in clinical.patient_jobs(p))]
        checkups = self.patients[16:] + self.patients[:12]  # new patients first, then old ones for a routine check
        self.upcoming = {}  # patient -> visit
        for offset in range(4):
            day = self.today + timedelta(days=offset)
            for slot, hour in enumerate((10, 11, 12, 15, 16, 17, 18, 19, 20) if offset == 0 else (11, 16, 18)):
                when = day + timedelta(hours=hour)
                dentist, chair = self.dentists[slot % 2], self.chairs[slot % 3]
                if waiting and slot % 2 == 0:
                    patient = waiting.pop(0)
                    visit = self._book(when, 60, patient, dentist, chair, kind="treatment", job_ids=[self.jobs[patient]])
                else:
                    patient = checkups.pop(0)
                    visit = self._book(when, 30, patient, dentist, chair, kind="checkup",
                                       complaint=CASES[slot % 6][0], source="walk_in" if slot % 4 == 1 else "phone")
                if visit is None:
                    continue
                if offset > 1:
                    self.upcoming[patient] = visit
                self._live(visit, slot, when)

    def _live(self, visit: int, slot: int, when: datetime) -> None:
        """Gives a visit the status it would have by now."""
        ended = when + timedelta(hours=1) <= self.now
        if slot == 5:
            self._service(SchedulingService, self.desk).cancel(visit, "Patient is travelling")
        elif ended and slot == 3:
            self._status(visit, "no_show")
        elif ended:
            self._status(visit, "arrived", "completed")
        elif when <= self.now:
            self._status(visit, "arrived")
        elif slot % 3 == 0:
            self._status(visit, "confirmed")

    def _money_and_calls(self) -> None:
        # An emergency on top of a normal booking, so an override shows on tomorrow's calendar.
        tomorrow = self.today + timedelta(days=1, hours=11, minutes=15)
        self._book(tomorrow, 30, self.patients[1], self.dentists[0], self.chairs[1], kind="checkup",
                   complaint="Swelling since last night", source="walk_in", override_reason="Emergency: facial swelling")
        leave = f"{self.today + timedelta(days=6):%Y-%m-%d}"
        self._service(ClinicService, self.owner).add_time_off(
            self.branch, self.dentist.staff_id, None, f"{leave} 10:00", f"{leave} 22:00", "Family wedding")
        billing = self._service(BillingService, self.desk)
        for days_ago, category, description, amount, method in (
                (18, "rent", "Clinic rent", 85000, "bank_transfer"), (12, "lab", "Zirconia crowns", 14000, "cash"),
                (6, "material", "Composite kit", 9500, "card"), (2, "utility", "Electricity bill", 23000, "bank_transfer"),
                (0, "material", "Gloves and masks", 2500, "cash"), (0, "other", "Tea and water", 600, "cash")):
            billing.add_expense(self.branch, category, description, amount, method,
                                f"{self.today - timedelta(days=days_ago):%Y-%m-%d}")
        clinical = self._service(ClinicalService, self.desk)
        owing = [j for p in self.jobs for j in clinical.patient_jobs(p) if j["status"] == "open" and j["balance"] >= 2000]
        for job, method in zip(owing[:3], ("cash", "mobile_wallet", "cash")):
            self._pay(job["id"], 2000, method, self.now)
        followups = self._service(FollowupService, self.desk)
        followups.queue_dues()
        for patient, reason, days in ((0, "recall", 0), (3, "follow_up", -1), (8, "recall", 5)):
            followups.add(self.patients[patient], None, f"{self.today + timedelta(days=days):%Y-%m-%d}", reason)

    def _portal(self, site_url: str) -> str:
        """One patient's link, and another patient's request waiting for the clinic."""
        (linked, _), (asking, visit) = list(self.upcoming.items())[:2]
        settings = self._service(PortalAccessService, self.owner)
        usual = settings.settings_of_clinic()
        settings.save_settings(usual | {"move_mode": "request"})
        patient = self._service(PortalService, Principal(
            staff_id=None, clinic_id=self.owner.clinic_id, role="patient", patient_id=asking))
        wanted = self.today + timedelta(days=5, hours=17)
        patient.move(visit, f"{wanted:%Y-%m-%d %H:%M}", "Any time after 5 pm is fine")
        settings.save_settings(usual)
        return self._service(PortalAccessService, self.desk).link(linked, False, site_url)["url"]
