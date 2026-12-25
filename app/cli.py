"""Server command line. The database is DENTAL_DB_PATH (see app/core/config.py).

python -m app.cli create-clinic
python -m app.cli create-admin          our own login for /admin; again with the same name = new password
python -m app.cli clinics
python -m app.cli reset-password --username sadia.karim
python -m app.cli set-subscription --clinic 1 --tier basic --paid-until 2027-12-31
python -m app.cli backup D:/backups
python -m app.cli demo
"""
import argparse
import json
import secrets
import sqlite3
from contextlib import closing
from datetime import date
from getpass import getpass
from pathlib import Path

from pydantic import TypeAdapter, ValidationError

from app.core import config
from app.core.config import ROOT, Settings
from app.core.database import Database
from app.core.errors import AppError
from app.core.permissions import Principal
from app.core.security import subscription_status
from app.core.types import Name, NewPassword
from app.core.unit_of_work import UnitOfWork
from app.demo import PASSWORD, build_demo
from app.modules.clinic.schemas import Username
from app.modules.clinic.service import ClinicService
from app.modules.control.service import ControlService


def _ask(label: str, kind, prompt=input) -> str:
    while True:
        try:
            return TypeAdapter(kind).validate_python(prompt(f"{label}: "))
        except ValidationError as error:
            print("  ", error.errors()[0]["msg"])


def create_clinic(settings: Settings, args) -> None:
    clinic, branch, owner = (_ask(q, Name) for q in ("Clinic name", "First branch name", "Owner's full name"))
    username = _ask("Owner's username", Username)
    password = _ask("Password (at least 10 characters)", NewPassword, getpass)
    if getpass("Password again: ") != password:
        raise SystemExit("The passwords are different. Nothing was saved.")
    database = Database(settings.db_path)
    database.create_if_missing()
    with closing(database.connect()) as con:
        principal = ClinicService.create_clinic(con, clinic, branch, owner, username, password)
    print(f"Created clinic {principal.clinic_id}, {clinic}. {username} can log in now.")


def create_admin(settings: Settings, args) -> None:
    username = _ask("Admin username", Username)
    password = _ask("Password (at least 10 characters)", NewPassword, getpass)
    if getpass("Password again: ") != password:
        raise SystemExit("The passwords are different. Nothing was saved.")
    with closing(_open(settings)) as con:
        ControlService.save_admin(con, username, password)
    print(f"{username} can log in at /admin now.")


def _open(settings: Settings) -> sqlite3.Connection:
    if not settings.db_path.exists():
        raise SystemExit(f"There is no database at {settings.db_path}.")
    return Database(settings.db_path).connect()


def clinics(settings: Settings, args) -> None:
    with closing(_open(settings)) as con, UnitOfWork(con, None) as uow:
        for c in uow.run("list_clinics"):
            print(f"{c['id']}. {c['name']} (since {c['created_at'][:10]}): {c['tier']}, until {c['paid_until'] or 'no end date'}, "
                  f"{subscription_status(c['paid_until'], c['grace_days'])}\n"
                  f"   {c['owner'] or 'no owner'}, {c['phone'] or 'no phone'}, {c['email'] or 'no email'}")


def reset_password(settings: Settings, args) -> None:
    """For an owner who is locked out. Call them back on the number we have before giving them the password."""
    with closing(_open(settings)) as con:
        with UnitOfWork(con, None) as uow:
            user = next(iter(uow.run("login_user", username=args.username.lower())), None)
        if user is None:
            raise SystemExit(f"There is no username {args.username}.")
        password = secrets.token_urlsafe(12)
        server = Principal(staff_id=None, clinic_id=user["clinic_id"], role="owner")
        ClinicService(con, server, settings).reset_password(user["staff_id"], password)
    print(f"Temporary password for {args.username}: {password}\nThey choose their own at the next login.")


def set_subscription(settings: Settings, args) -> None:
    server = Principal(staff_id=None, clinic_id=args.clinic, role="owner")
    with closing(_open(settings)) as con, UnitOfWork(con, server, write=True) as uow:
        plan = next((c for c in uow.run("list_clinics") if c["id"] == args.clinic), None)
        if plan is None:
            raise SystemExit(f"There is no clinic {args.clinic}.")
        if args.tier is not None:
            plan["tier"] = args.tier
        if args.paid_until is not None:
            plan["paid_until"] = None if args.paid_until == "none" else date.fromisoformat(args.paid_until).isoformat()
        if args.grace_days is not None:
            plan["grace_days"] = args.grace_days
        if args.limits is not None:
            plan["limits"] = json.dumps(json.loads(args.limits))
        uow.run("set_subscription", **{k: plan[k] for k in ("tier", "paid_until", "grace_days", "limits")})
    print(f"{plan['name']}: {plan['tier']}, paid until {plan['paid_until'] or 'no end date'}, "
          f"now {subscription_status(plan['paid_until'], plan['grace_days'])}")


def backup(settings: Settings, args) -> None:
    args.folder.mkdir(parents=True, exist_ok=True)
    target = args.folder / f"dental-{config.now():%Y-%m-%d-%H%M%S}.db"
    with closing(_open(settings)) as source, closing(sqlite3.connect(target)) as copy:
        source.backup(copy)
        copy.execute("pragma journal_mode = delete")  # one plain file, no -wal beside it
        result = copy.execute("pragma integrity_check").fetchone()[0]
    if result != "ok":
        raise SystemExit(f"The backup is damaged, do not rely on it: {target}")
    print(f"Backup checked and saved: {target}")
    print(f"X-rays and photos are separate files. Copy this folder too: {settings.files_dir}")


def demo(settings: Settings, args) -> None:
    link = build_demo(args.path, settings.site_url or "http://127.0.0.1:8000")
    print(f"Demo ready: {args.path}\nLogins: owner, dentist, desk. Password for all: {PASSWORD}\n"
          f"Patient portal: {link}\n"
          "Run it with DENTAL_DB_PATH set to that file and, without HTTPS, DENTAL_SECURE_COOKIE=0.")


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    commands = parser.add_subparsers(required=True)

    commands.add_parser("create-clinic", help="first clinic, branch and owner").set_defaults(run=create_clinic)

    commands.add_parser("create-admin", help="our own login for the admin page").set_defaults(run=create_admin)

    commands.add_parser("clinics", help="every clinic, its plan and contact").set_defaults(run=clinics)

    reset = commands.add_parser("reset-password", help="new temporary password, for a locked-out owner")
    reset.add_argument("--username", required=True)
    reset.set_defaults(run=reset_password)

    plan = commands.add_parser("set-subscription", help="change a clinic's plan")
    plan.add_argument("--clinic", type=int, required=True)
    plan.add_argument("--tier")
    plan.add_argument("--paid-until", help="YYYY-MM-DD, or none for no end date")
    plan.add_argument("--grace-days", type=int)
    plan.add_argument("--limits", help='JSON, stored but not enforced: {"chairs": 3}')
    plan.set_defaults(run=set_subscription)

    copy = commands.add_parser("backup", help="copy the database and check the copy")
    copy.add_argument("folder", type=Path)
    copy.set_defaults(run=backup)

    sample = commands.add_parser("demo", help="build a separate database with sample data")
    sample.add_argument("--path", type=Path, default=ROOT / "db" / "demo.db")
    sample.set_defaults(run=demo)

    args = parser.parse_args(argv)
    try:
        args.run(Settings.from_env(), args)
    except (AppError, ValueError) as error:
        raise SystemExit(getattr(error, "message", str(error))) from None


if __name__ == "__main__":
    main()
