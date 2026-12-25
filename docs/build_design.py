"""Regenerates docs/db-design.html from the real schema and queries.   python docs/build_design.py"""
import html
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "db"))
from db import build, queries  # noqa: E402

con = build(":memory:")
Q = queries()
e = html.escape


def box(x, y, w, h, title, sub="", hot=False):
    cls = "box hot" if hot else "box"
    t = f'<rect class="{cls}" x="{x}" y="{y}" width="{w}" height="{h}" rx="6"/>'
    t += f'<text class="t" x="{x + w / 2}" y="{y + (h / 2 + 4 if not sub else h / 2 - 3)}">{e(title)}</text>'
    if sub:
        t += f'<text class="s" x="{x + w / 2}" y="{y + h / 2 + 13}">{e(sub)}</text>'
    return t


def arrow(points, label="", lx=0, ly=0, dashed=False):
    d = "M" + " L".join(f"{x},{y}" for x, y in points)
    t = f'<path class="line{" dash" if dashed else ""}" d="{d}" marker-end="url(#a)"/>'
    if label:
        t += f'<text class="s" x="{lx}" y="{ly}">{e(label)}</text>'
    return t


def figure(w, h, body, caption):
    return (f'<figure><div class="scroll"><svg viewBox="0 0 {w} {h}" style="min-width:{int(w * .8)}px" '
            f'role="img" aria-label="{e(caption)}"><defs><marker id="a" viewBox="0 0 8 8" refX="7" refY="4" '
            'markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="currentColor"/>'
            f'</marker></defs>{body}</svg></div><figcaption>{e(caption)}</figcaption></figure>')


modules = figure(860, 330, "".join([
    box(340, 10, 180, 46, "1 core", "clinic, branch, staff"),
    box(150, 90, 180, 46, "2 patients", "records, files"),
    box(530, 90, 180, 46, "3 catalog", "price list"),
    box(340, 170, 180, 46, "4 clinical", "jobs, dental chart"),
    box(60, 250, 200, 46, "5 scheduling", "chairs, hours, sessions", True),
    box(330, 250, 200, 46, "6 billing", "payments, expenses"),
    box(600, 250, 200, 46, "7 follow-ups", "recalls, dues"),
    arrow([(360, 56), (260, 90)]), arrow([(500, 56), (600, 90)]),
    arrow([(260, 136), (375, 170)]), arrow([(600, 136), (485, 170)]),
    arrow([(370, 216), (180, 250)]), arrow([(430, 216), (430, 250)]), arrow([(490, 216), (680, 250)]),
    '<text class="s" x="430" y="322">8 platform (audit log + event outbox) watches all of the above; '
    'WhatsApp, email and calling agents will listen to its events</text>',
]), "Arrows point from a module to the ones built on it. No module reaches back down.")

erd = figure(900, 350, "".join([
    box(10, 90, 180, 52, "patient_patients", "who"),
    box(10, 270, 180, 52, "catalog_procedures", "what the clinic offers"),
    box(250, 180, 170, 52, "clinical_jobs", "treatment + price", True),
    box(680, 80, 190, 52, "sched_sessions", "booking = visit", True),
    box(680, 180, 190, 52, "bill_payments", "money in / refund"),
    box(680, 280, 190, 52, "followup_followups", "call later"),
    box(470, 8, 180, 40, "core_staff (dentist)"),
    box(470, 82, 180, 48, "sched_session_jobs", "treatments in a visit"),
    box(680, 8, 190, 40, "sched_chairs"),
    arrow([(190, 116), (250, 194)], "1 to many", 238, 146),
    arrow([(190, 296), (250, 218)], "1 to many", 238, 270),
    arrow([(420, 188), (470, 122)], "1 to many", 420, 146),
    arrow([(680, 106), (650, 106)]),
    arrow([(420, 206), (680, 206)], "paid in parts", 550, 199),
    arrow([(420, 224), (680, 300)], "after it is done", 560, 253),
    arrow([(650, 30), (700, 80)], "treats", 706, 56),
    arrow([(820, 48), (820, 80)], "seats", 842, 68),
]), "A visit can cover several jobs and a job can take several visits. Payments and follow-up point to the job.")

flow = figure(900, 450, "".join([
    box(20, 20, 210, 46, "Pick patient", "checkup, or open treatments"),
    box(20, 100, 210, 46, "free_slots", "times with a free chair"),
    box(20, 180, 210, 46, "find_conflicts", "shows every problem"),
    box(20, 260, 210, 46, "INSERT session", "inside BEGIN IMMEDIATE"),
    box(345, 260, 210, 46, "Database triggers", "last line of defence", True),
    box(670, 260, 210, 46, "Saved: booked", "event + audit row written"),
    box(345, 100, 210, 92, ""),
    '<text class="t" x="450" y="122">Refused with a code</text>'
    '<text class="s" x="450" y="141">chair_clash, patient_clash (hard)</text>'
    '<text class="s" x="450" y="156">dentist_clash, outside_hours (override)</text>'
    '<text class="s" x="450" y="171">time_off, not_a_dentist (hard)</text>'
    '<text class="s" x="450" y="186">checkup_needed (hard)</text>',
    box(670, 100, 210, 46, "Receptionist chooses", "other time, chair, dentist"),
    box(345, 370, 210, 46, "Override", "written reason, dentist/hours only"),
    arrow([(125, 66), (125, 100)]), arrow([(125, 146), (125, 180)]), arrow([(125, 226), (125, 260)]),
    arrow([(230, 283), (345, 283)], "check", 288, 275),
    arrow([(555, 283), (670, 283)], "passes", 612, 275),
    arrow([(450, 260), (450, 192)], "fails", 470, 230),
    arrow([(555, 123), (670, 123)]),
    arrow([(775, 100), (775, 60), (260, 60), (260, 123), (230, 123)], "try another slot", 520, 52),
    arrow([(450, 370), (450, 306)], "emergency", 488, 342, True),
]), "Clash resolution: the screen warns first, and the database still refuses a bad save.")

states = figure(860, 250, "".join([
    box(20, 90, 130, 40, "booked"), box(220, 20, 130, 40, "confirmed"),
    box(420, 90, 130, 40, "arrived"), box(690, 90, 140, 40, "completed"),
    box(220, 180, 130, 40, "no_show"), box(690, 180, 140, 40, "cancelled"),
    arrow([(110, 90), (220, 48)]), arrow([(350, 48), (450, 90)]),
    arrow([(150, 110), (420, 110)], "arrives", 285, 103),
    arrow([(550, 110), (690, 110)]),
    arrow([(85, 130), (220, 196)], "did not come", 110, 185),
    arrow([(350, 190), (450, 130)], "late, slot still free", 465, 168),
    arrow([(510, 130), (690, 200)], "left", 590, 154),
    '<text class="s" x="430" y="244">booked / confirmed can also be cancelled. Moving a visit puts it back to booked.</text>',
]), "The only status changes the database allows. Cancelled and no_show free the slot.")

checkup = figure(900, 150, "".join([
    box(10, 20, 150, 52, "Book a checkup", "complaint required"),
    box(195, 20, 150, 52, "Checkup completed", "dentist writes notes"),
    box(380, 20, 150, 52, "Staff assign jobs", "treatment + price", True),
    box(565, 20, 150, 52, "Book treatment", "clash rules apply"),
    box(750, 20, 140, 52, "Patient sees it", "asks to move / cancel"),
    arrow([(160, 46), (195, 46)]), arrow([(345, 46), (380, 46)]),
    arrow([(530, 46), (565, 46)]), arrow([(715, 46), (750, 46)]),
    arrow([(820, 72), (820, 110), (640, 110), (640, 72)], "staff accept or decline", 730, 126),
    arrow([(455, 110), (455, 72)], "checked elsewhere: written reason", 455, 126, True),
]), "The database refuses a job without a completed checkup, and a treatment visit without an open job.")

# Table cards, read from the real database
MODULES = [("core", "01_core"), ("patient", "02_patients"), ("catalog", "03_catalog"), ("clinical", "04_clinical"),
           ("sched", "05_scheduling"), ("bill", "06_billing"), ("followup", "07_followups"),
           ("platform", "08_platform"), ("auth", "09_auth"), ("portal", "10_portal"), ("signup", "11_signup"), ("control", "12_control")]
cards = ""
for prefix, filename in MODULES:
    rows = con.execute("select name, type from sqlite_master where type in ('table','view') "
                       "and instr(name, ?) = 1 order by rowid", (prefix + "_",))
    tables = ""
    for name, kind in rows.fetchall():
        refs = {r[3]: r[2] for r in con.execute(f"pragma foreign_key_list({name})") if r[3] != "clinic_id"}
        cols = ""
        for c in con.execute(f"pragma table_xinfo({name})").fetchall():
            tag = "PK" if c[5] else (f"→ {refs[c[1]]}" if c[1] in refs else "")
            cols += f"<li><code>{e(c[1])}</code><span>{e(tag)}</span></li>"
        label = " (view, calculated)" if kind == "view" else ""
        tables += f'<div class="card"><h4>{e(name)}{label}</h4><ul>{cols}</ul></div>'
    sql = (ROOT / "db" / "schema" / f"{filename}.sql").read_text(encoding="utf-8")
    cards += (f'<h3>{e(filename[3:])}</h3><div class="cards">{tables}</div>'
              f'<details><summary>SQL that creates it ({filename}.sql)</summary><pre>{e(sql)}</pre></details>')

# Feature commands, read from queries.sql
FEATURES = {
    "Setup: clinic, staff, chairs, price list, timetable": "set_actor create_clinic add_signup create_branch create_staff create_chair create_procedure list_procedures add_working_hours end_working_hours delete_working_hours list_working_hours list_clinics clinic_name set_subscription list_branches get_branch update_branch list_staff get_staff update_staff active_owners list_chairs get_chair update_chair get_procedure update_procedure",
    "Patient records": "next_number create_patient search_patients update_patient get_patient add_patient_file list_patient_files get_file patient_visit_list patient_history",
    "Dental chart and jobs": "add_tooth_finding dental_chart create_job checkups_to_assign job_progress get_job set_discount complete_job cancel_job",
    "Schedule and clash resolution": "find_conflicts free_slots visit_length book_session add_visit_jobs remove_visit_job reschedule_session set_session_status cancel_session save_visit_notes day_calendar get_visit add_refusal add_time_off list_time_off delete_time_off visits_hit_by_time_off unmarked_visits reminder_list",
    "Patient view and change requests": "patient_visits request_change withdraw_request open_requests get_request answer_request close_visit_requests get_portal_settings save_portal_settings get_link_version replace_link link_owner create_portal_session portal_session_user",
    "Billing and finance": "take_payment receipt_for_key remember_key refund void_payment get_payment day_payments patient_payments receipt patient_statement outstanding_dues add_expense day_expenses daily_summary daily_visits close_cash_day get_closing monthly_profit",
    "Follow-ups": "add_followup create_dues_followups due_followups get_followup close_followup",
    "Logins": "create_user login_user session_user user_profile login_failed login_succeeded create_token revoke_token revoke_tokens set_password reset_login set_two_step use_two_step_code",
    "Our admin page (never a clinic)": "save_admin admin_login admin_session admin_failed admin_succeeded add_admin_token revoke_admin_tokens signup_setting set_signup add_control_log",
    "Audit, export, add-on hooks": "record_history pilot_visits pilot_refusals export_patients export_payments unsent_events ack_event",
}
listed = " ".join(FEATURES.values()).split()
assert sorted(listed) == sorted(Q), f"feature list out of step with queries.sql: {set(listed) ^ set(Q)}"
commands = ""
for title, names in FEATURES.items():
    commands += f"<h3>{e(title)}</h3>"
    for n in names.split():
        commands += f"<details><summary><code>{n}</code> {e(Q[n][0])}</summary><pre>{e(Q[n][1])}</pre></details>"

page = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dental database v1 design</title>
<meta name="claude:search" content="Design plan for a dental clinic database: module map, table relationships, appointment clash rules, and the SQL for each feature.">
<style>
:root{{--bg:#f6f8f8;--fg:#14272b;--muted:#587076;--card:#fff;--edge:#cfdcde;--hot:#0d7d77}}
@media (prefers-color-scheme:dark){{:root{{--bg:#0f1719;--fg:#e4eeef;--muted:#93aaaf;--card:#172225;--edge:#2c3d41;--hot:#4fc4bc}}}}
body{{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 system-ui,sans-serif}}
main{{max-width:980px;margin:auto;padding:24px 16px 64px}}
h1{{font-size:28px;margin:0 0 4px}} h2{{margin:40px 0 8px;font-size:21px;border-bottom:2px solid var(--hot);padding-bottom:4px}}
h3{{margin:24px 0 8px;font-size:16px;text-transform:capitalize}} p{{color:var(--muted);margin:6px 0}}
a{{color:var(--hot)}} figure{{margin:12px 0}} figcaption{{color:var(--muted);font-size:13px}}
.scroll{{overflow-x:auto}} svg{{width:100%;height:auto;color:var(--muted)}}
.box{{fill:var(--card);stroke:var(--edge);stroke-width:1.5}} .hot{{stroke:var(--hot);stroke-width:2.5}}
.t{{fill:var(--fg);font:600 13px system-ui;text-anchor:middle}} .s{{fill:var(--muted);font:11px system-ui;text-anchor:middle}}
.line{{fill:none;stroke:currentColor;stroke-width:1.4}} .dash{{stroke-dasharray:5 4}}
.cards{{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px;align-items:start}}
.card{{background:var(--card);border:1px solid var(--edge);border-radius:8px;padding:8px 12px;min-width:0}}
.card h4{{margin:0 0 4px;font-size:13px;color:var(--hot)}} .card ul{{list-style:none;margin:0;padding:0}}
.card li{{display:flex;justify-content:space-between;gap:8px;font-size:12px}} .card span{{color:var(--muted);text-align:right;overflow-wrap:anywhere}}
details{{background:var(--card);border:1px solid var(--edge);border-radius:8px;margin:6px 0;padding:6px 12px}}
summary{{cursor:pointer}} pre{{overflow-x:auto;font:12px/1.5 ui-monospace,Consolas,monospace}}
</style></head><body><main>
<h1>Dental clinic database, v1</h1>
<p>SQLite now, Postgres after validation. Every table and query below is read from the project files; all {len(Q)} queries are exercised by <code>db/test.py</code>.</p>
<h2>1. Modules</h2>{modules}
<h2>2. How the main tables connect</h2>{erd}
<h2>3. Checkup first, then treatment</h2>{checkup}
<p>A change request never moves a visit or holds a slot. Accepting it runs the normal reschedule, so every clash rule applies.</p>
<h2>4. Booking and clash resolution</h2>{flow}{states}
<p>Times are half-open: 10:00–10:30 and 10:30–11:00 do not clash. Leave added over existing bookings does not move them; <code>visits_hit_by_time_off</code> lists who to call. Ramadan timings, including shifts past midnight, are dated timetable rows.</p>
<h2>5. Commands you run</h2>
<p>Test every rule and query:</p><pre>python db/test.py</pre>
<p>Create an empty database file, db/dev.db:</p><pre>python db/db.py</pre>
<p>Every write the app makes follows this shape. Every connection first runs <code>pragma foreign_keys = on</code>.</p>
<pre>BEGIN IMMEDIATE;          -- one writer at a time
  -- set_actor            who is doing it
  -- the queries below
COMMIT;                   -- or ROLLBACK on any error</pre>
<h2>6. SQL for each feature</h2><p>Open a line to see its SQL. <code>:names</code> are values the app fills in.</p>{commands}
<h2>7. Tables</h2>{cards}
<h2>8. To confirm with clinics</h2>
<p>Money is whole rupees. Families share phone numbers. A dentist may be double-booked only with a written reason.</p>
</main></body></html>"""

(ROOT / "docs" / "db-design.html").write_text(page, encoding="utf-8")
print("wrote docs/db-design.html")
