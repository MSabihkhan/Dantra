# Dental clinic software: decisions

Short record. Update it when a decision changes. Visual version: [docs/db-design.html](docs/db-design.html).

## Decided
| Date | Decision | Why |
|---|---|---|
| 2026-12-25 | **SQLite now, Postgres after validation** | Sabih's call. Nothing to install. |
| 2026-12-25 | Database first; WhatsApp, email and calling agent later | Add-ons attach through events, without changing core tables |
| 2026-12-25 | One schema file per module, table names prefixed by module | Modular; a module only depends on earlier ones |
| 2026-12-25 | **Job** = one procedure for one patient, and it is the bill | Instalments work without a separate invoice table |
| 2026-12-25 | **Session** = booking and visit in one row | Nothing copied between tables |
| 2026-12-25 | One visit can cover several jobs (`sched_session_jobs`) | Sabih's call: e.g. filling plus scaling in one sitting |
| 2026-12-25 | Clashes blocked inside the database (triggers) | Holds even if app code forgets to check |
| 2026-12-25 | Chair and patient never double-booked; dentist can be, with a written reason | Emergencies and walk-ins |
| 2026-12-25 | Payments are never edited or deleted, only voided or refunded | Cash control |
| 2026-12-25 | Balances are calculated, never stored | Cannot drift |
| 2026-12-25 | `clinic_id` on clinic data | Many clinics and branches without a rewrite |
| 2026-12-25 | Working style: Karpathy guidelines plugin | State assumptions, keep it simple, verify |
| 2026-12-25 | Database v1 approved | Sabih |
| 2026-12-25 | **Checkup first**: a job needs a completed checkup, a treatment visit needs an open job | Sabih's call. Enforced by the database |
| 2026-12-25 | A checkup can be skipped only with a written reason, which is logged | Paper patients already mid-treatment, or checked elsewhere |
| 2026-12-25 | Patients see their visits and *request* a move or cancel; staff accept or decline | Sabih's call. A request holds no slot; accepting runs the clash rules |
| 2026-12-25 | Appointment emails are a separate add-on (`addons/appointment_emails`), **not connected yet** | Reads the clinic database read-only and keeps its own log. Superseded by the next row |
| 2026-12-25 | **Emails go out from flowmentix.work@gmail.com** through `addons/appointment_emails/run.py`, only for clinics listed in `DENTAL_EMAIL_CLINICS` | Sabih's choice of address. The list stops a fake sign-up from sending mail in our name. Running on `dantra-1` since 2026-12-25 as its own service, for clinic 1 |
| 2026-12-25 | **CI/CD on GitHub Actions**: tests on every push, deploy only by hand, one Docker image. See `docs/deploy.md` | CI passes. The Deploy button is not connected to the server yet, so its last step fails on purpose |
| 2026-12-25 | **Test server: AWS Lightsail `dantra-1`, Mumbai, 1 GB, $7 a month from credit**, not ECS | SQLite needs one app and one permanent disk; ECS is for many copies. The AWS free plan ends 2027-02-05: upgrade before then or the account closes. Sign-up is off there |
| 2026-12-25 | **Our admin page at `/admin`**: every clinic's plan, pause, owner password reset, and the sign-up switch. Own logins and cookie, made with `python -m app.cli create-admin` | Clinics cannot reach it and it never shows patients. Pausing = an end date of yesterday with no extra days, so no new status was needed. Changes are kept in `control_log`. No 2-step login on it yet |
| 2026-12-25 | On a server, set `FORWARDED_ALLOW_IPS` to the HTTPS proxy's address. Changes to tables on a live database are run by hand, after a backup | Without it all users share one login limit. The app only creates a missing database |
| 2026-12-25 | **Patients can move or cancel visits themselves** from their private link, choosing only free slots | Sabih's call; replaces "requests only". Per clinic: move and cancel each set to self / request / off |
| 2026-12-25 | Online changes stop a set number of hours before the visit (default 24); reminder time is also a setting | Sabih's call. Both start at 24 for now, so the reminder arrives as online changes close; the email then says to call |
| 2026-12-25 | Moving a visit drops its old override reason | A moved emergency could land on a busy dentist unnoticed |
| 2026-12-25 | **Clinics can sign themselves up** at `/signup`: 30 free days, then 3 days' grace, then read-only | Sabih's price: first month free, then Rs 4,999 a month for a clinic, shown on the website's `/pricing`. Off until switched on at `/admin`; the days are `DENTAL_TRIAL_DAYS` |
| 2026-12-25 | Setup is 4 short steps (clinic, team, hours, prices) that can be left and continued | What is missing is read from the clinic's real data, so nothing extra is stored |
| 2026-12-26 | **Morning email to each dentist**, 1 hour before their first shift, with today's visits; time in `DENTAL_MORNING_MINUTES` | Sabih's idea. It names the patient and the treatment, but phone numbers, complaints and medical details stay in the app. Needs an email address in Settings > Staff, and only goes to clinics in `DENTAL_EMAIL_CLINICS` |
| 2026-12-26 | **Walkthrough video for clinics** (4 min, 8 parts, captions) at `/learn` on the website. Made by `video/walkthrough/` from real screens with made-up patients | Sabih wants one thing to give clients to learn from. When a screen changes a lot, record it again |

## Look
2026-12-25, Sabih's choice: **cobalt and lime**, light by default. Each person can pick Dark or Same as device; the choice stays on that device. Cobalt `#2447d8` for buttons and links, lime `#d7f56b` only to catch the eye, off-white `#fafbf7` behind. Status colors stay green, amber, blue and red. All set in `web/src/index.css`.

## Website
Product name: **Dantra**, Sabih's choice on 2026-12-25, knowing that Dantara (dental clinic software, India) is one letter away. Check IPO Pakistan before paying for print or a domain.

Landing page in `website/`, a separate git repository that this one ignores. Name, address, contact and Loom video are set in `website/src/site.ts`.

Live at https://dantra-delta.vercel.app. GitHub is not linked to Vercel, so a push does not deploy: run `vercel deploy --prod` in `website/`. The reveal video is made in `video/` and copied to `website/public/video/`.

## Built (2026-12-25)
Backend `app/`, screens `web/`, email add-on `addons/`. Shared contract: [docs/api-contract.md](docs/api-contract.md).
- FastAPI, no ORM; each module is router, service, repository. One transaction per action.
- Own login: Argon2 passwords, HttpOnly cookie, optional authenticator code, roles checked on every route, clinic taken from the login.
- Supabase Auth only when the SaaS hub needs one login for several products. Hooks are ready: clinic `public_id`, `core_subscriptions`, `external_auth_id`.
- An ended plan makes the clinic read-only; its data stays visible.
- Patients use a private signed link, no password, 60 days. Staff can replace it.
- Payments and refunds carry a one-time key, so pressing save again after a dropped connection does not take the money twice.
- One server gives both the screens and the API, so a clinic needs one web link.

## Before a pilot goes online
- Sign-up: write terms and a privacy policy and link them on the form, then open sign-up on the admin page. The website already links to it.
- A database made before sign-up existed needs `db/schema/11_signup.sql` run on it once; one made before the admin page needs `12_control.sql`.
- Real HTTPS address. Set `DENTAL_PORTAL_SECRET` (32+ random characters; without it the patient page is off) and `DENTAL_SITE_URL`.
- Keep `DENTAL_SECURE_COOKIE` at 1. Run **one** server process: login limits are kept in memory.
- Needs a server with a permanent disk, because SQLite and the X-rays are files.
- Daily backup: `python -m app.cli backup <folder>` copies the database only. Copy `DENTAL_FILES_DIR` too.
- Never put the demo clinic online: its password is public.

## Known gaps
- Sign-up does not check that the email or phone is real, because it sends no confirmation. Only a limit of 10 tries an hour per address holds back fake clinics.
- An owner who forgets their password cannot reset it alone: reset it on `/admin`, after calling them back.
- Paying is by hand: after payment extend the plan on `/admin`.
- The patient page does not show staff's answer to a request; staff send it by WhatsApp.
- A wrong finding on the tooth chart cannot be removed yet.
- A checkup that needs no treatment stays on the "needs a treatment" list.
- "Double-bookings stopped" misses clashes met while accepting a request, and counts ones later booked anyway.
- The server accepts overlapping working hours; only the screen refuses them.
- Two-step login secrets are stored unencrypted, and expired sessions are never cleaned up.

## Assumptions to confirm with clinics
- Money is whole rupees (no paisa).
- Times are Pakistan local time.
- Phone numbers are shared by families, so they are not unique.
- A checkup fee is a job assigned after the checkup, so it is charged after, not before.
- Same-day treatment is booked from the checkup's end time.
- A visit counts as one session for every job listed on it. A job not worked on that day is removed from the visit.

## Not enforced by the database (the app must do it)
- Who may do what (roles). The database stores the role only.
- A treatment visit having at least one job. Book the session and add its jobs in one transaction.
- Accepting a request: move or cancel the visit and `answer_request` in one transaction.
- Turning on `pragma foreign_keys = on` for every connection.
- Filtering every query by `clinic_id`.
- Running writes inside `BEGIN IMMEDIATE`.
- Adding leave or changing hours does not move existing bookings; run `visits_hit_by_time_off`.

## Left out of v1 on purpose
Invoices with tax numbers, prescriptions, lab work, inventory, new bookings made by patients online, automatic WhatsApp or SMS.

## Safety limits (full test, 25 December 2026)
- Only two password checks run at once. Each takes 64 MB, so 40 logins together used 2.4 GB; now about 220 MB. The rest wait in line.
- No new files when the disk has less than 2 GB free, so the database can always save.
- Known and accepted for now: sign-up does not check that an email or phone is real, `/admin` has no 2-step login, and 5 wrong passwords lock a username for 15 minutes, also when a stranger types them.

## Moving to Postgres (later)
- Clash triggers become `EXCLUDE USING gist` constraints.
- Text date-times become `timestamptz` (read as Asia/Karachi).
- `json_each` payment lines become `unnest`; `platform_context` becomes a session setting.

## Commands
Try it with sample data, then open http://127.0.0.1:8000. Logins `owner`, `dentist`, `desk`; password `demo-pass-2026`.
```powershell
python -m app.cli demo
```
```powershell
$env:DENTAL_DB_PATH="db/demo.db"; $env:DENTAL_SECURE_COOKIE="0"; $env:DENTAL_SIGNUP="1"; python -m uvicorn app.main:app --port 8000
```
A real clinic signs up at `/signup`, or starts with `python -m app.cli create-clinic`. `/admin` lists every clinic; make its login with `python -m app.cli create-admin`. After changing `web/`, run `npm run build` there.

Tests:
```powershell
python -m pytest -q
```
```powershell
python db/test.py
```
```powershell
python db/db.py
```
