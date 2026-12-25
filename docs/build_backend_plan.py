"""Regenerates docs/backend-plan.html (the proposed FastAPI design).   python docs/build_backend_plan.py"""
import html
from pathlib import Path

e = html.escape
LINE = 18  # height of one member line


def cls(x, y, w, name, attrs=(), methods=(), hot=False):
    """A UML class box. Returns (svg, height)."""
    parts = [p for p in (attrs, methods) if p]
    h = 28 + sum(len(p) * LINE + 8 for p in parts)
    s = f'<rect class="box{" hot" if hot else ""}" x="{x}" y="{y}" width="{w}" height="{h}" rx="5"/>'
    s += f'<text class="t" x="{x + w / 2}" y="{y + 19}">{e(name)}</text>'
    cy = y + 28
    for p in parts:
        s += f'<path class="sep" d="M{x},{cy} h{w}"/>'
        for i, m in enumerate(p):
            s += f'<text class="m" x="{x + 9}" y="{cy + 17 + i * LINE}">{e(m)}</text>'
        cy += len(p) * LINE + 8
    return s, h


def link(points, label="", lx=0, ly=0, kind="uses"):
    d = "M" + " L".join(f"{x},{y}" for x, y in points)
    end = "tri" if kind == "extends" else "a"
    s = f'<path class="line{" dash" if kind == "uses" else ""}" d="{d}" marker-end="url(#{end})"/>'
    if label:
        s += f'<text class="s" x="{lx}" y="{ly}">{e(label)}</text>'
    return s


def figure(w, h, body, caption):
    return (f'<figure><div class="scroll"><svg viewBox="0 0 {w} {h}" style="min-width:{int(w * .85)}px" role="img" '
            f'aria-label="{e(caption)}"><defs>'
            '<marker id="a" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto">'
            '<path d="M0,0 L8,4 L0,8" fill="none" stroke="currentColor"/></marker>'
            '<marker id="tri" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="12" markerHeight="12" orient="auto">'
            '<path class="tri" d="M1,1 L11,6 L1,11 z"/></marker></defs>'
            f'{body}</svg></div><figcaption>{e(caption)}</figcaption></figure>')


core = "".join([
    cls(10, 10, 210, "QueryCatalog", ["queries.sql"], ["get(name) -> sql"])[0],
    cls(10, 130, 210, "Database", ["path"], ["connect()  # FK on, WAL"])[0],
    cls(280, 50, 250, "UnitOfWork", ["principal, write"],
        ["__enter__()  # BEGIN, set actor", "__exit__()   # COMMIT / ROLLBACK", "run(name, **params)"], True)[0],
    cls(590, 10, 230, "Principal", ["staff_id, clinic_id, role"])[0],
    cls(590, 110, 230, "PermissionPolicy", ["role -> permissions"], ["require(principal, perm)"])[0],
    cls(120, 260, 260, "BaseRepository", ["uow"],
        ["one(name, **params)", "all(name, **params)", "# adds :clinic itself"], True)[0],
    cls(470, 260, 260, "BaseService", ["principal, db"], ["read() -> UnitOfWork", "write() -> UnitOfWork"])[0],
    cls(10, 450, 240, "SchedulingRepository", [],
        ["insert_visit()  add_jobs()", "move()  set_status()", "free_slots()  conflicts()"])[0],
    cls(330, 450, 260, "SchedulingService", ["repository, uow"],
        ["free_slots()  check()", "book()  reschedule()", "set_status()  cancel()", "add_time_off()"])[0],
    cls(670, 450, 220, "schedule router", ["HTTP only, no rules"], ["POST /visits", "GET /schedule/day"])[0],
    link([(280, 80), (220, 50)]), link([(280, 120), (220, 160)]),
    link([(590, 40), (530, 70)]), link([(705, 80), (705, 110)]),
    link([(250, 260), (330, 178)], "runs SQL through", 215, 220),
    link([(560, 260), (480, 178)], "opens", 550, 215),
    link([(130, 450), (220, 372)], kind="extends"),
    link([(470, 450), (580, 360)], kind="extends"),
    link([(330, 500), (250, 500)], "uses", 290, 492),
    link([(670, 500), (590, 500)], "calls", 630, 492),
])
classes = figure(900, 590, core,
                 "Solid triangle: inherits. Dashed arrow: uses. Scheduling is shown in full; "
                 "every other module has the same router, service, repository shape.")

# The other modules: (name, service methods, routes)
MODULES = [
    ("auth", "AuthService", ["login()", "logout()", "current_principal()", "change_password()"]),
    ("clinic", "ClinicService", ["add_staff()", "add_branch()", "add_chair()", "set_hours()"]),
    ("patients", "PatientService", ["register()", "search()", "update()", "history()", "attach_file()"]),
    ("catalog", "CatalogService", ["list()", "add()", "update()"]),
    ("clinical", "ClinicalService", ["chart()", "add_finding()", "prescribe()", "progress()", "complete()"]),
    ("billing", "BillingService", ["take_payment()", "refund()", "void()", "statement()", "add_expense()",
                                   "daily()", "close_day()"]),
    ("followups", "FollowupService", ["due()", "add()", "queue_dues()", "close()"]),
    ("admin", "AdminService", ["export_csv()", "audit_history()"]),
]
cards = "".join(
    f'<div class="card"><h4>{e(svc)}</h4><ul>{"".join(f"<li><code>{e(m)}</code></li>" for m in ms)}</ul>'
    f'<small>+ {e(name)} router and repository</small></div>' for name, svc, ms in MODULES)


def chain(boxes, caption):
    body, x = "", 10
    for i, (title, sub, hot) in enumerate(boxes):
        body += (f'<rect class="box{" hot" if hot else ""}" x="{x}" y="10" width="126" height="52" rx="6"/>'
                 f'<text class="t" x="{x + 63}" y="32">{e(title)}</text><text class="s" x="{x + 63}" y="49">{e(sub)}</text>')
        if i < len(boxes) - 1:
            body += link([(x + 126, 36), (x + 152, 36)], kind="flow")
        x += 152
    return figure(x - 6, 72, body, caption)


flow = chain([
    ("Request", "HTTPS + token", False), ("Router", "validates input", False), ("Auth guard", "who, allowed?", True),
    ("Service", "business rules", False), ("Repository", "named SQL", False), ("SQLite", "clash triggers", True),
], "One direction only. A layer never calls the layer above it.")

PATTERNS = [
    ("Layered modules", "router → service → repository, one folder per DB module", "Change one module without touching the rest"),
    ("Repository", "SchedulingRepository and friends run the tested queries.sql", "SQL in one place; Postgres move stays local"),
    ("Service layer", "SchedulingService.book() saves a visit and its treatments", "Rules are testable without HTTP"),
    ("Unit of Work", "UnitOfWork wraps one BEGIN IMMEDIATE transaction", "All or nothing; audit log knows who"),
    ("Dependency injection", "FastAPI Depends() builds principal and services", "Easy to swap in tests"),
    ("Factory", "create_app(settings)", "A fresh app per test"),
    ("Policy", "PermissionPolicy holds the role table", "Permissions readable in one file"),
    ("Error mapper", "database codes → HTTP status and message", "Clashes answered the same way everywhere"),
    ("Outbox (already built)", "add-ons read platform_outbox_events", "WhatsApp or calling agent attaches later"),
]
pattern_rows = "".join(f"<tr><td><b>{e(a)}</b></td><td>{e(b)}</td><td>{e(c)}</td></tr>" for a, b, c in PATTERNS)

# (method, path, who). O owner, D dentist, R receptionist
API = {
    "Auth": [("POST", "/auth/login", "anyone"), ("POST", "/auth/logout", "ODR"), ("GET", "/auth/me", "ODR"),
             ("POST", "/auth/password", "ODR")],
    "Clinic setup": [("GET", "/staff  /branches  /chairs  /working-hours", "ODR"),
                     ("POST", "/staff  /branches  /chairs  /working-hours", "O"), ("POST", "/working-hours/end", "O")],
    "Patients": [("GET", "/patients?q=", "ODR"), ("POST", "/patients", "ODR"), ("GET PATCH", "/patients/{id}", "ODR"),
                 ("GET", "/patients/{id}/history", "OD"), ("POST", "/patients/{id}/files", "ODR")],
    "Catalog, chart, jobs": [("GET", "/procedures", "ODR"), ("POST PATCH", "/procedures", "O"),
                             ("GET", "/patients/{id}/chart", "OD"), ("POST", "/patients/{id}/findings", "OD"),
                             ("GET", "/patients/{id}/jobs", "ODR"), ("POST", "/jobs  (needs a checkup; discount: owner only)", "ODR"), ("GET", "/checkups/to-assign", "ODR"),
                             ("POST", "/jobs/{id}/complete", "OD")],
    "Schedule": [("GET", "/schedule/day  /schedule/free-slots", "ODR"), ("POST", "/schedule/check", "ODR"),
                 ("POST", "/visits", "ODR"), ("PATCH", "/visits/{id}/time  /visits/{id}/status", "ODR"),
                 ("POST", "/visits/{id}/cancel", "ODR"), ("PUT DELETE", "/visits/{id}/jobs/{job_id}", "ODR"),
                 ("PUT", "/visits/{id}/notes", "OD"), ("GET", "/visits/unmarked  /visits/reminders", "ODR"),
                 ("POST", "/time-off  (returns visits to move)", "O")],
    "Patient (own secure link, no password)": [("GET", "/my/visits  /my/treatments", "patient"),
                ("POST", "/my/visits/{id}/change-request", "patient"), ("DELETE", "/my/change-requests/{id}", "patient")],
    "Change requests (staff)": [("GET", "/change-requests", "ODR"),
                ("POST", "/change-requests/{id}/accept  (moves the visit)  /decline", "ODR"),
                ("POST", "/patients/{id}/link  (create or replace)", "ODR")],
    "Billing": [("POST", "/payments  /cash-closings", "OR"), ("GET", "/receipts/{no}", "OR"),
                ("GET", "/patients/{id}/statement  /dues", "OR"), ("POST", "/refunds  /payments/{id}/void", "O"),
                ("POST", "/expenses", "OR"), ("GET", "/reports/daily", "OR"), ("GET", "/reports/monthly", "O")],
    "Follow-ups, admin": [("GET", "/followups/due", "ODR"), ("POST PATCH", "/followups", "ODR"),
                          ("GET", "/export/patients.csv  /export/payments.csv", "O"), ("GET", "/audit", "O")],
}
NAMES = {"O": "owner", "D": "dentist", "R": "desk"}
api = ""
for group, rows in API.items():
    trs = "".join(
        f'<tr><td class="verb">{e(v)}</td><td><code>{e(p)}</code></td><td class="who">'
        + (e(w) if w in ("anyone", "patient") else " ".join(f'<i>{NAMES[c]}</i>' for c in w)) + "</td></tr>"
        for v, p, w in rows)
    api += f'<details{" open" if group == "Schedule" else ""}><summary><b>{e(group)}</b></summary><div class="scroll"><table>{trs}</table></div></details>'

SECURITY = [
    ("Passwords", "Argon2 hash; lock after 5 wrong tries for 15 minutes"),
    ("Sessions", "Random token, only its hash stored; expires after 12 hours; logout revokes it"),
    ("Clinic isolation", "clinic_id comes from the token, never from the request; the repository adds it"),
    ("Patient link", "Long random link per patient, only its hash stored; expires and can be replaced. Shows visits and treatment names only: no phone, notes, medical alerts or money"),
    ("Permissions", "Checked on every route; anything not granted is refused"),
    ("Input", "Pydantic strict models, unknown fields rejected; SQL only with named parameters"),
    ("Files", "Images and PDF only, size limit, random file names, served only after a permission check"),
    ("Leaks", "No patient data or tokens in logs; errors never show SQL; CORS limited to our site"),
    ("First owner", "Created by a command on the server, not by a public sign-up page"),
]
security = "".join(f"<tr><td><b>{e(a)}</b></td><td>{e(b)}</td></tr>" for a, b in SECURITY)

TREE = """app/
  main.py          create_app()
  core/            database.py  unit_of_work.py  base.py  security.py  permissions.py  errors.py
  modules/
    auth/  clinic/  patients/  catalog/  clinical/  scheduling/  billing/  followups/  admin/
      router.py    service.py    repository.py    schemas.py
  cli.py           create the first clinic and owner
db/                unchanged, plus schema/09_auth.sql
tests/             one file per module, plus security tests"""

page = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dental backend v1 plan</title>
<meta name="claude:search" content="Proposed FastAPI backend for a dental clinic system: request flow, class diagram, design patterns, API routes with role permissions, and security measures.">
<style>
:root{{--bg:#f6f8f8;--fg:#14272b;--muted:#587076;--card:#fff;--edge:#cfdcde;--hot:#0d7d77}}
@media (prefers-color-scheme:dark){{:root{{--bg:#0f1719;--fg:#e4eeef;--muted:#93aaaf;--card:#172225;--edge:#2c3d41;--hot:#4fc4bc}}}}
body{{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 system-ui,sans-serif}}
main{{max-width:980px;margin:auto;padding:24px 16px 64px}}
h1{{font-size:28px;margin:0 0 4px}} h2{{margin:36px 0 8px;font-size:21px;border-bottom:2px solid var(--hot);padding-bottom:4px}}
p,figcaption{{color:var(--muted)}} figcaption{{font-size:13px}} figure{{margin:12px 0}}
.scroll{{overflow-x:auto}} svg{{width:100%;height:auto;color:var(--muted)}}
.box{{fill:var(--card);stroke:var(--edge);stroke-width:1.5}} .hot{{stroke:var(--hot);stroke-width:2.5}}
.sep{{stroke:var(--edge)}} .tri{{fill:var(--bg);stroke:currentColor}}
.t{{fill:var(--fg);font:600 13px system-ui;text-anchor:middle}} .s{{fill:var(--muted);font:11px system-ui;text-anchor:middle}}
.m{{fill:var(--fg);font:11px ui-monospace,Consolas,monospace;white-space:pre}}
.line{{fill:none;stroke:currentColor;stroke-width:1.4}} .dash{{stroke-dasharray:5 4}}
.cards{{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}}
.card{{background:var(--card);border:1px solid var(--edge);border-radius:8px;padding:8px 12px;min-width:0}}
.card h4{{margin:0 0 4px;color:var(--hot);font-size:13px}} .card ul{{list-style:none;margin:0 0 6px;padding:0}}
.card li{{font-size:12px}} small{{color:var(--muted)}}
table{{border-collapse:collapse;width:100%;font-size:13px}} td{{border-bottom:1px solid var(--edge);padding:5px 10px 5px 0;vertical-align:top}}
.verb{{white-space:nowrap;color:var(--hot);font-weight:600}} .who{{text-align:right;white-space:nowrap}}
.who i{{font-style:normal;font-size:11px;border:1px solid var(--edge);border-radius:9px;padding:1px 7px}}
details{{background:var(--card);border:1px solid var(--edge);border-radius:8px;margin:6px 0;padding:6px 12px}}
summary{{cursor:pointer}} code,pre{{font:12px/1.5 ui-monospace,Consolas,monospace}} pre{{overflow-x:auto}}
</style></head><body><main>
<h1>Dental backend v1: the plan</h1>
<p>FastAPI on the approved SQLite database. Proposal only: no backend code exists yet.</p>
<h2>1. How a request travels</h2>{flow}
<h2>2. Class diagram</h2>{classes}<div class="cards">{cards}</div>
<h2>3. Design patterns</h2><div class="scroll"><table>{pattern_rows}</table></div>
<p>Left out on purpose: an ORM (the SQL is already tested), State classes for visit status (the database enforces it), and microservices.</p>
<h2>4. API</h2><p>All routes start with /api/v1. Open a group to see who may call each route.</p>{api}
<h2>5. Security</h2><div class="scroll"><table>{security}</table></div>
<h2>6. Folders</h2><pre>{e(TREE)}</pre>
<h2>7. Changes to the approved database</h2>
<p><b>Already done:</b> checkup-first rule, patient change requests, and the reschedule fix (an old override no longer carries over).</p>
<p><b>Add 09_auth.sql:</b> auth_users (login, password hash, failed tries, lock), auth_tokens (token hash, expiry, revoked) and auth_patient_links (token hash, expiry, revoked). The database has no place for passwords today.</p>
<p><b>Add small queries:</b> list staff, branches, chairs and hours; get one patient; edit staff and procedures.</p>
<h2>8. Build order</h2>
<p>1 core + auth, 2 clinic + patients + catalog, 3 scheduling, 4 clinical + billing, 5 follow-ups + admin. Each step ends with its tests passing.</p>
</main></body></html>"""

(Path(__file__).parent / "backend-plan.html").write_text(page, encoding="utf-8")
print("wrote docs/backend-plan.html")
