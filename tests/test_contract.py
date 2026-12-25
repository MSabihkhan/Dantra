"""Reads docs/api-contract.md and holds the server to it."""
import re
from pathlib import Path

import pytest
from fastapi.routing import APIRouter, iter_route_contexts

from app.core.errors import CODES
from app.core.security import Guard, allow
from app.core.unit_of_work import CATALOG
from app.main import OPEN_ROUTES, refuse_unguarded_routes
from tests.conftest import Clinic, browser, refused

TEXT = (Path(__file__).parents[1] / "docs" / "api-contract.md").read_text(encoding="utf-8")


def contract_routes():
    """[(method, path, who)]"""
    found = []
    for cell, who in re.findall(r"^\| ((?:GET|POST|PUT|PATCH|DELETE)[^|]*) \| ([^|]+) \|", TEXT, re.M):
        for methods, paths in re.findall(r"((?:[A-Z]+, )*[A-Z]+) (/[^ ,]+(?:, /[^ ,]+)*)", cell):
            for method in methods.split(", "):
                for path in paths.split(", "):
                    found.append((method, path.strip(), who.strip()))
    return found


ROUTES = contract_routes()
same = lambda path: re.sub(r"\{\w+\}", "{}", path)


def test_the_contract_was_read():
    assert len(ROUTES) > 75 and ("DELETE", "/visits/{id}/jobs/{job_id}", "ODR") in ROUTES


def test_every_contract_route_exists_and_nothing_else(app):
    built = {(m, same(r.path.removeprefix("/api/v1"))) for r in iter_route_contexts(app.routes) for m in r.methods}
    assert built == {(m, same(p)) for m, p, _ in ROUTES}


def test_error_codes_match_the_contract():
    table = TEXT.split("### Errors")[1].split("## Auth")[0]
    listed = {code: int(status) for status, codes in re.findall(r"^\| (\d{3}) \| (.*) \|$", table, re.M)
              for code in re.findall(r"`(\w+)`", codes) if code != "fields"}
    assert listed == {code: status for code, (status, _) in CODES.items()}


def test_every_route_declares_who_may_use_it(app):
    checked = 0
    for route in iter_route_contexts(app.routes):
        if route.path not in OPEN_ROUTES:
            assert any(isinstance(d.call, Guard) for d in route.dependant.dependencies), route.path
            checked += 1
    assert checked > 70


def test_the_server_refuses_to_start_with_an_open_route(app):
    router = APIRouter()
    router.add_api_route("/forgotten", lambda: 1)
    app.include_router(router)
    with pytest.raises(RuntimeError, match="forgotten"):
        refuse_unguarded_routes(app)
    with pytest.raises(AssertionError):
        allow("no such permission")


def test_roles_on_every_route(app):
    """The three roles against every route: refused exactly where the contract says so."""
    clinic = Clinic(app)
    clinic.owner.headers["X-Test"] = "1"
    people = {"O": clinic.owner, "D": clinic.dentist, "R": clinic.desk}
    for method, path, who in ROUTES:
        if who in ("anyone", "patient") or who.startswith("anyone") or path == "/auth/logout":
            continue
        if who == "admin":  # a clinic's login means nothing there
            for person in people.values():
                refused(person.request(method, "/api/v1" + re.sub(r"\{\w+\}", "999", path)), "not_logged_in")
            continue
        for letter, person in people.items():
            answer = person.request(method, "/api/v1" + re.sub(r"\{\w+\}", "999", path))
            code = answer.json().get("error", {}).get("code") if answer.content and "json" in answer.headers.get(
                "content-type", "") and isinstance(answer.json(), dict) else None
            assert (code == "forbidden") == (letter not in who), (method, path, letter, answer.text)
            assert answer.status_code not in (401, 500), (method, path, letter, answer.text)


def test_nothing_works_without_a_login(app):
    stranger = browser(app)
    for method, path, who in ROUTES:
        if who.startswith("anyone"):
            continue
        answer = stranger.request(method, "/api/v1" + re.sub(r"\{\w+\}", "1", path))
        refused(answer, "link_expired" if who == "patient" else "not_logged_in")


def test_every_write_needs_the_csrf_header(clinic):
    for method, path, _ in ROUTES:
        if method != "GET":
            answer = clinic.owner.request(method, "/api/v1" + re.sub(r"\{\w+\}", "1", path), headers={"X-Requested-With": ""})
            refused(answer, "csrf")


def test_every_query_is_limited_to_the_clinic():
    before_login = {"set_actor", "create_clinic", "list_clinics", "login_user", "session_user", "link_owner",
                    "portal_session_user", "save_admin", "admin_login", "admin_session", "admin_failed",
                    "admin_succeeded", "add_admin_token", "revoke_admin_tokens", "signup_setting", "set_signup",
                    "add_control_log"}
    assert {name for name, sql in CATALOG._sql.items() if ":clinic" not in sql} == before_login
