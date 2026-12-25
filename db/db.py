"""Build the SQLite database and load the named queries.   python db/db.py  ->  db/dev.db"""
import re
import sqlite3
from pathlib import Path

HERE = Path(__file__).parent


def build(path):
    con = sqlite3.connect(path, isolation_level=None)  # we control transactions ourselves
    con.execute("pragma foreign_keys = on")  # must be set on EVERY connection
    for f in sorted((HERE / "schema").glob("*.sql")):
        con.executescript(f.read_text(encoding="utf-8"))
    return con


def queries():
    """{name: (description, sql)} from queries.sql"""
    text = (HERE / "queries.sql").read_text(encoding="utf-8")
    out = {}
    for block in re.split(r"^-- name: ", text, flags=re.M)[1:]:
        head, body = block.split("\n", 1)
        name, desc = (x.strip() for x in head.split("|", 1))
        out[name] = (desc, re.sub(r"^-- =====.*$", "", body, flags=re.M).strip())
    return out


if __name__ == "__main__":
    target = HERE / "dev.db"
    if target.exists():
        raise SystemExit(f"{target} already exists; delete it first to rebuild.")
    build(target).close()
    print(f"created {target}")
