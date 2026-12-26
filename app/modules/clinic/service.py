import sqlite3
from datetime import date, timedelta

from app.core import config, security
from app.core.base import BaseService
from app.core.errors import invalid
from app.core.permissions import Principal
from app.core.unit_of_work import UnitOfWork
from app.modules.clinic.repository import ClinicRepository


class ClinicService(BaseService[ClinicRepository]):
    repository = ClinicRepository

    @staticmethod
    def create_clinic(con: sqlite3.Connection, clinic: str, branch: str, owner: str, username: str,
                      password: str, phone: str | None = None, email: str | None = None,
                      trial_days: int | None = None) -> Principal:
        """First clinic, branch and owner: from the server's command line, or a clinic that signs itself up."""
        password_hash = security.hash_password(password)
        with UnitOfWork(con, Principal(staff_id=None, clinic_id=0, role="owner"), write=True) as uow:
            clinic_id = uow.run("create_clinic", name=clinic)[0]["id"]
            uow.principal = Principal(staff_id=None, clinic_id=clinic_id, role="owner")
            repo = ClinicRepository(uow)
            repo.add_branch(name=branch, address=None, phone=None)
            staff_id = repo.add_staff(owner, phone, email, "owner", True)
            repo.add_login(staff_id, username, password_hash, must_change=False)
            if email is not None:
                uow.run("add_signup", email=email)
            if trial_days is not None:
                last_day = (config.now().date() + timedelta(days=trial_days)).isoformat()
                uow.run("set_subscription", tier="trial", paid_until=last_day, grace_days=3, limits="{}")
        return Principal(staff_id=staff_id, clinic_id=clinic_id, role="owner")

    # ----- Branches and chairs -----
    def branches(self) -> list[dict]:
        with self.read() as repo:
            return repo.branches()

    def add_branch(self, **data) -> dict:
        with self.write() as repo:
            return repo.branch(repo.add_branch(**data))

    def update_branch(self, branch_id: int, changes: dict) -> dict:
        with self.write() as repo:
            branch = repo.branch(branch_id) | changes
            repo.update_branch(branch.pop("id"), **branch)
            return repo.branch(branch_id)

    def chairs(self, branch_id: int | None) -> list[dict]:
        with self.read() as repo:
            if branch_id is not None:
                repo.branch(branch_id)
            return repo.chairs(branch_id)

    def add_chair(self, branch_id: int, name: str) -> dict:
        with self.write() as repo:
            repo.branch(branch_id)
            return repo.chair(repo.add_chair(branch_id, name))

    def update_chair(self, chair_id: int, changes: dict) -> dict:
        with self.write() as repo:
            chair = repo.chair(chair_id) | changes
            repo.update_chair(chair_id, chair["name"], chair["active"])
            return repo.chair(chair_id)

    # ----- Staff -----
    def staff(self) -> list[dict]:
        with self.read() as repo:
            return repo.all_staff()

    def add_staff(self, full_name: str, phone: str | None, role: str, takes_patients: bool, username: str,
                  temporary_password: str, email: str | None = None, must_change: bool = True) -> dict:
        password_hash = security.hash_password(temporary_password)
        with self.write() as repo:
            staff_id = repo.add_staff(full_name, phone, email, role, takes_patients)
            repo.add_login(staff_id, username, password_hash, must_change)
            return repo.staff(staff_id)

    def update_staff(self, staff_id: int, changes: dict) -> dict:
        with self.write() as repo:
            repo.update_staff(repo.staff(staff_id) | changes)
            if repo.active_owners() == 0:
                raise invalid("active" if changes.get("active") is False else "role",
                              "The clinic needs at least one active owner.")
            staff = repo.staff(staff_id)
            if not staff["active"]:
                repo.sign_out(staff_id)
            return staff

    def reset_password(self, staff_id: int, temporary_password: str) -> None:
        password_hash = security.hash_password(temporary_password)
        with self.write() as repo:
            repo.reset_login(staff_id, password_hash)
            repo.sign_out(staff_id)

    # ----- Timetable and time off -----
    def hours(self, dentist_id: int | None) -> list[dict]:
        with self.read() as repo:
            if dentist_id is not None:
                repo.staff(dentist_id)
            return repo.hours(dentist_id, self.today())

    def replace_hours(self, dentist_id: int, branch_id: int, valid_from: str, hours: list[dict]) -> list[dict]:
        last_day = (date.fromisoformat(valid_from) - timedelta(days=1)).isoformat()
        with self.write() as repo:
            repo.dentist(dentist_id)
            repo.branch(branch_id)
            repo.replace_hours(dentist_id, branch_id, valid_from, last_day, hours)
            return repo.hours(dentist_id, self.today())

    def time_off(self, day: str) -> list[dict]:
        with self.read() as repo:
            return repo.time_off(day)

    def add_time_off(self, branch_id: int | None, dentist_id: int | None, chair_id: int | None,
                     starts_at: str, ends_at: str, reason: str) -> dict:
        if ends_at <= starts_at:
            raise invalid("ends_at", "The end must be after the start.")
        with self.write() as repo:
            if branch_id is not None:
                repo.branch(branch_id)
            if dentist_id is not None:
                repo.staff(dentist_id)
            if chair_id is not None:
                repo.chair(chair_id)
            new_id = repo.add_time_off(branch=branch_id, dentist=dentist_id, chair=chair_id,
                                       start=starts_at, end=ends_at, reason=reason)
            return {"id": new_id, "visits_to_move": repo.visits_to_move(new_id)}

    def delete_time_off(self, time_off_id: int) -> None:
        with self.write() as repo:
            repo.delete_time_off(time_off_id)
