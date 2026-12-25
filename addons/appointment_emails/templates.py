"""The wording of the four emails. No treatment or medical details: families share inboxes."""
from datetime import datetime, timedelta
from email.message import EmailMessage
from email.utils import formataddr
from html import escape

WORDS = {
    "booked": ("Your appointment is booked", "Your appointment is booked. We look forward to seeing you."),
    "moved": ("Your appointment has changed", "Your appointment has changed. Please note the new details."),
    "cancelled": ("Your appointment is cancelled", "This appointment has been cancelled. Call us to book another time."),
    "reminder": ("Reminder: your appointment is coming up", "This is a reminder of your appointment."),
}


def when(text):
    """'2027-01-04 17:30' -> ('Monday 4 January 2027', '5:30 PM')"""
    t = datetime.strptime(text, "%Y-%m-%d %H:%M")
    return f"{t:%A} {t.day} {t:%B %Y}", f"{t.hour % 12 or 12}:{t:%M %p}"


def portal_part(kind, visit, settings, link, now):
    """(button text, sentence below it). Promises only what the portal will really allow."""
    if not link:
        return None, "" if kind == "cancelled" else "Need to change it? Please call the clinic."
    if kind == "cancelled":
        return "See your appointments", ""
    deadline = datetime.strptime(visit["starts_at"], "%Y-%m-%d %H:%M") - timedelta(
        hours=settings["change_cutoff_hours"])
    can = [word for word, mode in (("move", settings["move_mode"]), ("cancel", settings["cancel_mode"]))
           if mode != "off"]
    if not can or now >= deadline:
        return "See your appointment", "To change it now, please call the clinic."
    words = " or ".join(can)
    asks = any(settings[f"{w}_mode"] == "request" for w in can)
    return (f"See, {words} your appointment",
            "You can {} it online until {}, {}.{}".format(
                words, *when(deadline.strftime("%Y-%m-%d %H:%M")),
                " The clinic will confirm your request." if asks else ""))


def render(kind, visit, to, sender, settings, now, link=None, old_start=None):
    title, intro = WORDS[kind]
    day, time = when(visit["starts_at"])
    rows = [("Date", day), ("Time", time), ("Dentist", visit["dentist"]),
            ("Clinic", ", ".join(x for x in (visit["clinic"], visit["branch"], visit["address"]) if x))]
    if kind == "moved" and old_start and old_start != visit["starts_at"]:
        rows.insert(0, ("Was", "{}, {}".format(*when(old_start))))
    if visit["phone"]:
        rows.append(("Phone", visit["phone"]))
    button, help_text = portal_part(kind, visit, settings, link, now)
    ending = "This link is private to you, please do not forward it. " if button else ""
    ending += "The clinic does not see replies to this email, please call instead. To stop these emails, tell the clinic."

    m = EmailMessage()  # refuses line breaks in headers, so a name cannot inject one
    m["Subject"] = f"{title}: {day}, {time}"
    m["From"] = formataddr((visit["clinic"], sender))
    m["To"] = to
    m.set_content("\n".join([f"Dear {visit['patient']},", "", intro, "",
                             *(f"{k}: {v}" for k, v in rows), "",
                             *([f"{button}: {link}", ""] if button else []),
                             *([help_text, ""] if help_text else []), ending]))
    cells = "".join(
        f'<tr><td style="padding:6px 16px 6px 0;color:#5b6b6f">{k}</td>'
        f'<td style="padding:6px 0;{"text-decoration:line-through;color:#5b6b6f" if k == "Was" else "font-weight:600"}">'
        f"{escape(v)}</td></tr>" for k, v in rows)
    m.add_alternative(
        '<div style="max-width:480px;margin:auto;padding:24px;font:16px/1.5 Arial,sans-serif;color:#17282c">'
        f'<p style="margin:0 0 16px;color:#2447d8;font-weight:700">{escape(visit["clinic"])}</p>'
        f'<h1 style="font-size:20px;margin:0 0 12px">{title}</h1>'
        f'<p>Dear {escape(visit["patient"])},<br>{intro}</p>'
        f'<table style="border-collapse:collapse;margin:16px 0">{cells}</table>'
        + (f'<p style="margin:20px 0 12px"><a href="{escape(link)}" style="display:inline-block;padding:13px 22px;'
           f'border-radius:8px;background:#2447d8;color:#ffffff;font-weight:700;text-decoration:none">{button}</a></p>'
           if button else "")
        + (f"<p>{help_text}</p>" if help_text else "")
        + f'<p style="font-size:13px;color:#5b6b6f">{ending}</p></div>', subtype="html")
    return m
