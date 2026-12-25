import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager

from app.core import config
from app.core.config import Settings
from app.core.errors import AppError
from app.core.permissions import Principal
from app.core.unit_of_work import UnitOfWork


class BaseRepository:
    def __init__(self, uow: UnitOfWork):
        self.uow = uow

    def all(self, query: str, /, **params) -> list[dict]:
        return self.uow.run(query, **params)

    def one(self, query: str, /, **params) -> dict | None:
        rows = self.all(query, **params)
        return rows[0] if rows else None

    def must(self, query: str, /, **params) -> dict:
        """The row, or 404. Another clinic's row counts as not found."""
        row = self.one(query, **params)
        if row is None:
            raise AppError("not_found")
        return row

    # Records that several modules refer to
    def branch(self, branch_id: int) -> dict:
        return self.must("get_branch", branch=branch_id)

    def staff(self, staff_id: int) -> dict:
        return self.must("get_staff", staff=staff_id)

    def dentist(self, staff_id: int) -> dict:
        staff = self.staff(staff_id)
        if not (staff["takes_patients"] and staff["active"]):
            raise AppError("not_a_dentist")
        return staff

    def patient(self, patient_id: int) -> dict:
        return self.must("get_patient", patient=patient_id)

    def job(self, job_id: int) -> dict:
        return self.must("get_job", job=job_id)

    def next_number(self, counter: str) -> int:
        return self.one("next_number", counter=counter)["last_no"]


class BaseService[Repo: BaseRepository]:
    repository: type[Repo]
    read_only_message: str | None = None

    def __init__(self, con: sqlite3.Connection, principal: Principal, settings: Settings):
        self.con, self.principal, self.settings = con, principal, settings
        self.now = config.now  # the demo data builder sets this to a past day

    @contextmanager
    def read(self) -> Iterator[Repo]:
        with UnitOfWork(self.con, self.principal) as uow:
            yield self.repository(uow)

    @contextmanager
    def write(self) -> Iterator[Repo]:
        """Every change to clinic data goes through here, so this is where an ended plan stops it."""
        if self.principal.read_only:
            raise AppError("subscription_read_only", self.read_only_message)
        with self.write_account() as repo:
            yield repo

    @contextmanager
    def write_account(self) -> Iterator[Repo]:
        """Login, logout, passwords and opening the portal: these work even when the plan has ended."""
        with UnitOfWork(self.con, self.principal, write=True) as uow:
            yield self.repository(uow)

    def today(self) -> str:
        return self.now().strftime("%Y-%m-%d")

    def minute(self) -> str:
        return self.now().strftime("%Y-%m-%d %H:%M")
