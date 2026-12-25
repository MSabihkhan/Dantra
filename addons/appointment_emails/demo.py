"""Plays a made-up week through the real module and writes docs/email-demo.html. Sends nothing.
   python addons/appointment_emails/demo.py"""
import sys
import tempfile
from datetime import datetime
from html import escape as e
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from fake_clinic import FakeClinic  # noqa: E402
from mailer import DEFAULTS, AppointmentMailer  # noqa: E402
from portal_link import portal_link  # noqa: E402

clock = {"now": datetime(2027, 1, 1, 10, 0)}
outbox, network = [], {"up": True}
settings = dict(DEFAULTS)
SECRET = "demo-only-secret-never-used-for-real-links"


class PageSender:
    def send(self, message):
        if not network["up"]:
            raise ConnectionError
        outbox.append(message)


steps = []
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    clinic = FakeClinic(Path(tmp) / "clinic.db")
    bilal = clinic.patient("Bilal Ahmed", "bilal@example.com")
    mehwish = clinic.patient("Mehwish Tariq", "mehwish@example.com")
    usman = clinic.patient("Usman Ghani", None)
    mailer = AppointmentMailer(Path(tmp) / "clinic.db", Path(tmp) / "mail.db", PageSender(), clinic.address_of,
                               "appointments@example.com",
                               lambda c, p: portal_link("https://clinic.example", SECRET, p, 1, clock["now"]),
                               lambda c: settings, lambda: clock["now"])

    def step(time, title, action=None, note=""):
        new = datetime.strptime(time, "%Y-%m-%d %H:%M")
        assert new >= clock["now"], "steps must be in time order"
        clock["now"] = new
        result = action() if action else None
        n = len(outbox)
        top = mailer.own.execute("select coalesce(max(id), 0) from emails").fetchone()[0]
        mailer.run_once()
        log = mailer.own.execute("select * from emails where id > ? order by id", (top,)).fetchall()
        steps.append((clock["now"], title, outbox[n:], [r for r in log if r["status"] != "sent"], note))
        return result

    b = step("2027-01-01 10:00", "Reception books Bilal for Monday at 12:00 PM",
             lambda: clinic.book(bilal, "2027-01-04 12:00"))
    m = step("2027-01-01 11:30", "Reception books Mehwish for Tuesday at 6:00 PM",
             lambda: clinic.book(mehwish, "2027-01-05 18:00"))
    step("2027-01-01 12:15", "Usman books by phone but gives no email address",
         lambda: clinic.book(usman, "2027-01-04 15:00"))
    step("2027-01-01 16:00", "Mehwish's visit moves to Wednesday at 5:00 PM",
         lambda: clinic.move(m, "2027-01-06 17:00"))
    def book_late():
        clinic.book(bilal, "2027-01-03 20:00")
    step("2027-01-02 21:00", "Bilal books a second visit, 23 hours ahead", book_late)

    step("2027-01-03 11:59", "24 hours and 1 minute before Bilal's visit", note="Too early for the reminder.")
    step("2027-01-03 12:00", "Exactly 24 hours before Bilal's visit")
    step("2027-01-03 12:01", "The module checks again a minute later", note="Already reminded, so nothing is sent.")


    def cancel_offline():
        network["up"] = False
        clinic.status(m, "cancelled")
    step("2027-01-04 09:00", "Mehwish cancels, but the email service is down", cancel_offline)
    network["up"] = True
    step("2027-01-04 09:05", "The email service is back; the module tries again")
    step("2027-01-05 17:00", "24 hours before the visit Mehwish cancelled", note="The visit was cancelled, so no reminder.")
    mailer.clinic.close(), mailer.own.close(), clinic.con.close()

assert len(outbox) == 6, len(outbox)
REASON = {"ConnectionError": "could not send; will retry in 5 minutes"}
items = ""
for time, title, emails, held, note in steps:
    right = "".join(f'<article><p class="meta">To {e(m["To"])}<br><b>{e(m["Subject"])}</b></p>'
                    f'{m.get_body(("html",)).get_content()}</article>' for m in emails)
    for r in held:
        right += f'<p class="none"><b>No email sent:</b> {e(REASON.get(r["reason"], r["reason"]))}.</p>'
    if not right:
        right = f'<p class="none"><b>No email.</b> {e(note)}</p>'
    items += (f'<li class="{"sent" if emails else ""}"><time>{time:%a} {time.day} {time:%b}, '
              f'{time.hour % 12 or 12}:{time:%M %p}</time><h2>{e(title)}</h2>{right}</li>')

page = f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Appointment emails demo</title>
<meta name="claude:search" content="A timeline of a made-up week at a dental clinic, showing the email a patient gets when a visit is booked, moved, cancelled or 24 hours away, and the cases where no email is sent."><style>
:root{{--bg:#f6f8f8;--fg:#17282c;--muted:#5b6b6f;--edge:#d3dddf;--hot:#0b6e68}}
@media (prefers-color-scheme:dark){{:root{{--bg:#0f1719;--fg:#e4eeef;--muted:#9aafb3;--edge:#2c3d41;--hot:#4fc4bc}}}}
*{{box-sizing:border-box}} body{{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,sans-serif}}
main{{max-width:680px;margin:auto;padding:28px 16px 64px}} h1{{font-size:26px;margin:0 0 8px}}
main>p{{color:var(--muted);margin:0 0 24px}} ol{{list-style:none;margin:0;padding:0}}
li{{position:relative;border-left:2px solid var(--edge);padding:0 0 32px 24px}} li:last-child{{padding-bottom:0}}
li::before{{content:"";position:absolute;left:-7px;top:6px;width:12px;height:12px;border-radius:50%;background:var(--bg);border:2px solid var(--muted)}}
li.sent::before{{background:var(--hot);border-color:var(--hot)}}
time{{font-size:13px;color:var(--muted)}} h2{{font-size:17px;margin:2px 0 10px}} .none{{margin:0;color:var(--muted)}}
article{{background:#fff;color:#17282c;border:1px solid var(--edge);border-radius:10px;overflow:hidden}}
.meta{{margin:0;padding:12px 24px;border-bottom:1px solid #d3dddf;font-size:14px;color:#5b6b6f;overflow-wrap:anywhere}} .meta b{{color:#17282c}}
</style></head><body><main><h1>Appointment emails: a week in the clinic</h1>
<p>Each step below was run through the real module with made-up patients. {len(outbox)} emails were produced and none were really sent. Settings used: reminder 24 hours before, changes allowed online until 24 hours before.</p>
<ol>{items}</ol></main></body></html>"""
out = Path(__file__).resolve().parents[2] / "docs" / "email-demo.html"
out.write_text(page, encoding="utf-8")
for time, title, emails, held, note in steps:
    print(f"{time:%a %H:%M}  {title}\n           -> " + (emails[0]["Subject"] if emails else "no email: " + (held[0]["reason"] if held else note)))
