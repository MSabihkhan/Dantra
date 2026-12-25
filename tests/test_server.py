"""The parts around the modules: web files, headers, errors, logs, command line."""
import logging
import sqlite3
from dataclasses import replace

import pytest

from app import cli
from app.core.config import Settings
from app.core.database import DEMO_PORTAL_SECRET
from app.core.middleware import HideQueryStrings
from app.main import create_app
from tests.conftest import browser, login, refused


def test_web_app_is_served_with_fallback(settings, clock):
    dist = settings.web_dir
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<html>app</html>")
    (dist / "assets" / "a.js").write_text("let a")
    settings.db_path.with_name("secret.txt").write_text("secret")
    client = browser(create_app(settings))
    for path in ("/", "/patients/5", "/my"):
        assert client.get(path).text == "<html>app</html>", path
    assert client.get("/assets/a.js").text == "let a"
    for path in ("/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt", "/..%5csecret.txt", "/assets/..%2f..%2fsecret.txt",
                 "/%00", "/C:/Windows/win.ini"):
        answer = client.get(path)
        assert "secret" not in answer.text and "[fonts]" not in answer.text and answer.status_code < 500, path
    refused(client.get("/api/v1/nothing"), "not_found")
    refused(client.get("/api"), "not_found")
    refused(client.request("PUT", "/api/v1/health"), "not_found")


def test_headers_and_docs(app, settings):
    client = browser(app)
    answer = client.get("/api/v1/health")
    assert answer.json() == {"ok": True} and answer.headers["cache-control"] == "no-store"
    assert "frame-ancestors 'none'" in answer.headers["content-security-policy"]
    assert answer.headers["x-frame-options"] == "DENY" and answer.headers["referrer-policy"] == "no-referrer"
    assert "access-control-allow-origin" not in client.get("/api/v1/health", headers={"Origin": "https://evil.test"}).headers
    assert client.get("/api/docs").status_code == client.get("/api/openapi.json").status_code == 404
    dev = browser(create_app(replace(settings, dev=True, secure_cookie=False)))
    assert dev.get("/api/docs").status_code == dev.get("/api/openapi.json").status_code == 200


def test_crashes_say_nothing_and_log_no_patient_data(clinic, monkeypatch, caplog):
    from app.modules.patients.service import PatientService

    def crash(self, text):
        raise RuntimeError(f"failed for {text}")
    monkeypatch.setattr(PatientService, "search", crash)
    with caplog.at_level(logging.DEBUG):
        answer = clinic.owner.get("/api/v1/patients", params={"q": "Ali Raza"})
    assert answer.status_code == 500 and answer.json()["error"]["code"] == "server_error"
    assert answer.headers["x-content-type-options"] == "nosniff"
    logged = "".join(r.getMessage() for r in caplog.records if r.name.startswith("uvicorn"))
    assert "RuntimeError" in logged and "Ali" not in logged


def test_access_log_drops_the_query_string():
    record = logging.LogRecord("uvicorn.access", 20, "", 0, '%s - "%s %s HTTP/%s" %d',
                               ("1.2.3.4", "GET", "/api/v1/patients?q=0300", "1.1", 200), None)
    assert HideQueryStrings().filter(record) and "0300" not in record.getMessage()


def test_broken_requests(clinic):
    refused(clinic.owner.post("/api/v1/patients", content=b"{nope", headers={"Content-Type": "application/json"}), "invalid")
    refused(clinic.owner.post("/api/v1/patients", content=b"x" * 2_000_000), "invalid")
    refused(clinic.owner.get("/api/v1/patients/99999999999999999999999"), "invalid")
    refused(clinic.owner.get("/api/v1/patients/abc"), "invalid")


def test_settings_from_the_environment(monkeypatch, tmp_path):
    monkeypatch.setenv("DENTAL_SECURE_COOKIE", "0")
    monkeypatch.setenv("DENTAL_DB_PATH", str(tmp_path / "a.db"))
    settings = Settings.from_env()
    assert (settings.secure_cookie, settings.dev, settings.db_path) == (False, False, tmp_path / "a.db")
    monkeypatch.setenv("DENTAL_SECURE_COOKIE", "maybe")
    with pytest.raises(ValueError):
        Settings.from_env()
    with pytest.raises(ValueError):
        Settings(portal_secret="short")


# ----- Command line -----
@pytest.fixture
def server(monkeypatch, tmp_path, clock):
    monkeypatch.setenv("DENTAL_DB_PATH", str(tmp_path / "real.db"))
    return tmp_path


def test_create_clinic_plan_and_backup(server, monkeypatch, capsys):
    answers = iter(["Smile", "Main", "Dr A", "x", "Boss"])
    passwords = iter(["short", "long-enough-1", "long-enough-1"])
    monkeypatch.setattr(cli._ask, "__defaults__", (lambda _: next(answers),))
    monkeypatch.setattr(cli, "getpass", lambda _: next(passwords))
    cli.main(["create-clinic"])
    app = create_app(Settings.from_env())
    assert login(app, "boss", "long-enough-1").get("/api/v1/auth/me").json()["clinic"]["name"] == "Smile"

    cli.main(["set-subscription", "--clinic", "1", "--tier", "basic", "--paid-until", "2026-01-01", "--limits", '{"chairs": 3}'])
    plan = login(app, "boss", "long-enough-1").get("/api/v1/auth/me").json()["subscription"]
    assert plan == {"tier": "basic", "status": "read_only", "paid_until": "2026-01-01"}
    cli.main(["set-subscription", "--clinic", "1", "--paid-until", "none"])
    for wrong in (["--clinic", "9"], ["--clinic", "1", "--paid-until", "soon"], ["--clinic", "1", "--limits", "{"]):
        with pytest.raises(SystemExit):
            cli.main(["set-subscription", *wrong])

    cli.main(["backup", str(server / "copies")])
    copy, = (server / "copies").iterdir()
    con = sqlite3.connect(copy)
    assert con.execute("select name from core_clinics").fetchall() == [("Smile",)]
    con.close()
    with pytest.raises(SystemExit):
        cli.main(["demo", "--path", str(server / "real.db")])
    assert login(app, "boss", "long-enough-1")


@pytest.mark.parametrize("now", ["2027-01-04 16:20", "2027-01-08 00:05", "2027-01-10 23:55"])
def test_demo(server, settings, capsys, clock, now):
    clock.set(now)
    path = server / "demo.db"
    for _ in range(2):  # a demo may replace a demo
        cli.main(["demo", "--path", str(path)])
    app = create_app(replace(settings, db_path=path, portal_secret=None))
    for username in ("owner", "dentist", "desk"):
        assert login(app, username, "demo-pass-2026").get("/api/v1/auth/me").json()["must_change_password"] is False
    owner = login(app, "owner", "demo-pass-2026")
    assert len(owner.get("/api/v1/change-requests").json()) == 1
    assert len(owner.get("/api/v1/chairs").json()) == 3
    link = next(line for line in capsys.readouterr().out.splitlines()[::-1] if "/my#" in line)
    home = browser(app).post("/api/v1/portal/session", json={"token": link.split("#")[1]})
    assert home.json()["upcoming"][0]["can_move"] is True


def test_the_demo_secret_never_works_on_real_data(settings, clock):
    with pytest.raises(RuntimeError):
        create_app(replace(settings, portal_secret=DEMO_PORTAL_SECRET))


def test_web_files_are_compressed_and_cached_but_api_answers_are_not(settings, clock):
    assets = settings.web_dir / "assets"
    assets.mkdir(parents=True)
    (settings.web_dir / "index.html").write_text("<html>app</html>")
    (assets / "a.js").write_text("let a;" * 500)
    client = browser(create_app(settings))
    script = client.get("/assets/a.js")
    assert script.headers["content-encoding"] == "gzip" and "immutable" in script.headers["cache-control"]
    assert client.get("/").headers["cache-control"] == "no-cache"
    assert client.get("/assets/gone.js").headers["cache-control"] == "no-cache"
    api = client.get("/api/v1/health")
    assert "content-encoding" not in api.headers and api.headers["cache-control"] == "no-store"
