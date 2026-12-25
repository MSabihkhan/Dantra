import importlib.util
import sqlite3
from contextlib import closing
from pathlib import Path

from app.core.config import ROOT

# Loaded by path: scripts in db/, docs/ and addons/ know the same file as the module "db", and one name cannot mean both.
_spec = importlib.util.spec_from_file_location("dental_schema", ROOT / "db" / "db.py")
schema = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(schema)

# Written into sample databases by "python -m app.cli demo". Only such a file may use DEMO_PORTAL_SECRET.
DEMO_MARK = 0x44454D4F
DEMO_PORTAL_SECRET = "demo-only-secret-never-for-real-patients"


class QueryCatalog:
    """The named SQL in db/queries.sql."""

    def __init__(self):
        self._sql = {name: sql for name, (_, sql) in schema.queries().items()}

    def get(self, name: str) -> str:
        return self._sql[name]


class Database:
    def __init__(self, path: Path):
        self.path = Path(path)

    def create_if_missing(self) -> None:
        if not self.path.exists():
            self.path.parent.mkdir(parents=True, exist_ok=True)
            schema.build(self.path).close()

    def is_demo(self) -> bool:
        with closing(self.connect()) as con:
            return con.execute("pragma application_id").fetchone()[0] == DEMO_MARK

    def connect(self) -> sqlite3.Connection:
        # One connection per request; FastAPI may run parts of a request on different threads.
        con = sqlite3.connect(self.path, isolation_level=None, check_same_thread=False)
        con.row_factory = sqlite3.Row
        con.execute("pragma busy_timeout = 5000")
        con.execute("pragma foreign_keys = on")
        con.execute("pragma journal_mode = wal")
        return con
