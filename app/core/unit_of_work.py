import sqlite3

from app.core.database import QueryCatalog
from app.core.errors import from_database
from app.core.permissions import Principal

CATALOG = QueryCatalog()


class UnitOfWork:
    """One transaction: all of it is saved, or none of it."""

    def __init__(self, con: sqlite3.Connection, principal: Principal | None, write: bool = False):
        self.con, self.principal, self.write = con, principal, write

    def __enter__(self) -> "UnitOfWork":
        try:
            self.con.execute("begin immediate" if self.write else "begin")
        except sqlite3.Error as error:
            raise from_database(error) from None
        if self.write:
            self.run("set_actor", user=self.principal.staff_id, actor="patient" if self.principal.role == "patient" else "staff")
        return self

    def __exit__(self, kind, error, trace) -> None:
        if error is None:
            try:
                self.con.execute("commit")
                return
            except sqlite3.Error as failed:
                error = failed
        if self.con.in_transaction:
            self.con.execute("rollback")
        if isinstance(error, sqlite3.Error):
            raise from_database(error) from None

    def run(self, query: str, /, **params) -> list[dict]:
        if self.principal:
            params["clinic"] = self.principal.clinic_id  # always from the login, never from the request
        return [dict(row) for row in self.con.execute(CATALOG.get(query), params).fetchall()]
