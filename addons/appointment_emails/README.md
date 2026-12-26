# Appointment emails

Emails patients when a visit is booked, moved or cancelled, and before the visit (24 hours unless changed).
Each email carries the patient's private portal link and says until when they can change the visit online.

Dentists get a **morning email** with today's visits, 1 hour before their day starts (`morning.py`).

```powershell
python addons/appointment_emails/demo.py
```
```powershell
python -m pytest addons/appointment_emails -q
```

## How it works
Every minute, `AppointmentMailer.run_once()`:
1. **Reads** new events from `platform_outbox_events` (the clinic database is opened read-only).
2. **Finds** visits that need a reminder (`reminder_hours`).
3. **Checks** each email just before sending: consent, address, and that the news is still true.
4. **Sends**, or retries after 5, 10, 20 and 40 minutes, then marks it failed.

The morning email goes to active staff who see patients and have an email address in Settings > Staff. The day starts
with their first shift or visit, after leave and holidays; on a day off nothing is sent. `DENTAL_MORNING_MINUTES`
changes the hour (60), and 0 turns it off. If the server was off until the day began, that day's email is skipped.

Its own small database records what was sent, so nothing goes out twice. One exception: if the
program is killed between sending and recording, that one email repeats.

## Switch it on
1. **App password.** Sign in to the sending Gmail account, turn on 2-Step Verification, then make an app password at
   https://myaccount.google.com/apppasswords. Put it in the project's `.env` file as `DENTAL_SMTP_PASSWORD`.
2. **Try it.** This sends one sample email to that same account:
```powershell
python addons/appointment_emails/run.py test
```
3. **Choose the clinics:** `DENTAL_EMAIL_CLINICS=1,4` in `.env`. `python -m app.cli clinics` shows the numbers.
4. **Run it** beside the clinic system, with the same `DENTAL_DB_PATH`, `DENTAL_PORTAL_SECRET` and `DENTAL_SITE_URL`:
```powershell
python addons/appointment_emails/run.py
```
It sends nothing for the sample clinic, and nothing for bookings made before its first start.
Without a public `DENTAL_SITE_URL` the emails carry no patient link.

Gmail is fine for a pilot. It limits how many emails go out in a day, and patients see the Gmail address.
Later, use an email service with our own domain: only the `DENTAL_SMTP_...` settings change.
