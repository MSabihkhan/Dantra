# API contract v1

The backend implements this; the frontend relies on it. Change it here first, then in both.

## Conventions
- Base path `/api/v1`. JSON in and out, `snake_case`. In production FastAPI also serves the built frontend, so there is one origin and one link.
- **Login:** an HttpOnly, SameSite=Strict cookie `dental_session`. The frontend never sees the token.
- **CSRF:** every non-GET request must send header `X-Requested-With: dental`, or gets 403 `csrf`.
- Date-time: `"YYYY-MM-DD HH:MM"`, Pakistan local time. Date: `"YYYY-MM-DD"`. Money: integer rupees.
- Lists return a plain array. Creates return 201 and at least `{id}`. Unknown request fields are rejected.
- `?` after a field = optional, may be null.
- `clinic_id` is never sent or returned. Roles: O owner, D dentist, R receptionist.

### Errors
`{"error": {"code": "chair_clash", "message": "That chair is already booked then."}}`; the message is plain English, safe to show.

| HTTP | Codes |
|---|---|
| 401 | `not_logged_in`, `link_expired` (portal), `bad_login`, `code_required` (2-step code missing), `bad_code` |
| 402 | `subscription_read_only` (writes only; reading always works) |
| 403 | `forbidden`, `csrf`, `password_change_required` |
| 404 | `not_found` (also for another clinic's records) |
| 409 | `chair_clash`, `patient_clash`, `dentist_clash`*, `outside_hours`*, `time_off`, `not_a_dentist`, `checkup_needed`, `checkup_has_no_jobs`, `job_not_open`, `bad_status`, `already_exists`, `overpaid`, `day_closed`, `too_late_to_change`, `change_not_allowed`, `slot_not_available`, `request_already_waiting`, `request_already_answered` |
| 422 | `invalid` with `fields: {name: message}` |
| 423 | `locked` (too many wrong passwords) |
| 429 | `slow_down` |

\* Can be overridden by resending with `override_reason`.

## Auth
| Route | Who | Body | Returns |
|---|---|---|---|
| POST /auth/login | anyone | `username, password, code?` | Me |
| POST /auth/logout | ODR | | 204 |
| GET /auth/me | ODR | | Me |
| POST /auth/password | ODR | `current_password, new_password` (min 10 characters) | 204; other sessions are signed out |
| POST /auth/two-step/start | ODR | | `{secret, otpauth_url}` |
| POST /auth/two-step/enable | ODR | `code` | 204 |
| POST /auth/two-step/disable | ODR | `password` | 204 |

**Me** `{staff_id, full_name, username, role, takes_patients, must_change_password, two_step_enabled, clinic: {public_id, name}, subscription: {tier, status: "active"|"grace"|"read_only", paid_until?}}`
While `must_change_password` is true, only me, password and logout work.

## Sign-up
Off unless the server has `DENTAL_SIGNUP=1`, or as set on the admin page. At most 10 tries an hour per address.

| Route | Who | Body | Returns |
|---|---|---|---|
| GET /signup | anyone | | `{open, trial_days}` |
| POST /signup | anyone, rate limited | `clinic_name, full_name, phone, email, username, password` | 201 Me, and sets the login cookie. 403 `forbidden` when closed, 409 `already_exists` when the username is taken |

It makes the clinic, one branch ("Main branch") and its owner, on tier `trial` until today plus `trial_days`, then 3 days' grace. The rest of the setup uses the normal routes below.

## Clinic setup
| Route | Who | Body / query | Returns |
|---|---|---|---|
| GET /branches | ODR | | `[{id, name, address?, phone?}]` |
| POST /branches, PATCH /branches/{id} | O | `name, address?, phone?` | Branch |
| GET /chairs | ODR | `branch_id?` | `[{id, branch_id, name, active}]` |
| POST /chairs | O | `branch_id, name` | Chair |
| PATCH /chairs/{id} | O | `name, active` | Chair |
| GET /staff | ODR | | `[{id, full_name, phone?, email?, role, takes_patients, active, username?}]` (`email`: the dentist's morning email goes there) |
| POST /staff | O | `full_name, phone?, email?, role, takes_patients, username, temporary_password` | Staff |
| PATCH /staff/{id} | O | `full_name, phone?, email?, role, takes_patients, active` (deactivating signs them out; the last active owner cannot be removed) | Staff |
| POST /staff/{id}/reset-password | O | `temporary_password` | 204 (must change at next login; also turns off 2-step) |
| GET /working-hours | ODR | `dentist_id?` | current and future rows `[{id, dentist_id, branch_id, weekday (1=Mon), start_time "HH:MM", end_time, valid_from, valid_to?}]` |
| PUT /working-hours/{dentist_id} | O | `branch_id, valid_from, hours: [{weekday, start_time, end_time}]`; replaces that dentist's timetable from that date | rows |
| GET /time-off | ODR | `from` date | `[{id, branch_id?, dentist_id?, dentist?, chair_id?, chair?, starts_at, ends_at, reason}]` |
| POST /time-off | O | `branch_id?, dentist_id?, chair_id?, starts_at, ends_at, reason` | `{id, visits_to_move: [{id, starts_at, full_name, phone, dentist}]}` |
| DELETE /time-off/{id} | O | | 204 |

## Patients
| Route | Who | Body / query | Returns |
|---|---|---|---|
| GET /patients | ODR | `q?` (name, phone or file number), max 20 | `[{id, patient_no, full_name, phone, medical_alerts?}]` |
| POST /patients | ODR | `full_name, phone, email?, gender?, date_of_birth?, address?, medical_alerts?, contact_consent` | Patient |
| GET /patients/{id} | ODR | | Patient |
| PATCH /patients/{id} | ODR | same fields as POST | Patient |
| GET /patients/{id}/visits | ODR | | newest first `[{id, kind, starts_at, ends_at, status, dentist, treatments?, complaint?, notes?}]` (`notes` is null for R) |
| GET /patients/{id}/jobs | ODR | | `[Job]` |
| GET /patients/{id}/chart | OD | | `[{tooth, condition?, work?}]` |
| POST /patients/{id}/findings | OD | `tooth, surface?, condition, note?` | `{id}` |
| GET /patients/{id}/files | ODR | | `[{id, kind, note?, uploaded_at}]` |
| POST /patients/{id}/files | ODR | multipart `file, kind (xray\|photo\|document), note?`; JPG, PNG, WebP, PDF up to 10 MB | `{id}` |
| GET /files/{id} | ODR | | the file |
| GET /patients/{id}/statement | OR | | `{lines: [{job_id, procedure, tooth?, net_price, paid, balance}], payments: [Payment], balance}` |

**Patient** `{id, patient_no, full_name, phone, email?, gender?, date_of_birth?, address?, medical_alerts?, contact_consent, created_at}`. Phones are saved as `+923001234567`; `0300 1234567` is accepted.
**Job** `{id, procedure, tooth?, dentist_id?, dentist?, status: "open"|"done"|"cancelled", planned_sessions, sessions_done, agreed_price, discount, balance, minutes}`. Teeth are FDI numbers as text (`"36"`). `condition`: caries, filled, crown, missing, root_canal, fracture, mobile, implant, other.

## Procedures (price list) and treatments (jobs)
| Route | Who | Body / query | Returns |
|---|---|---|---|
| GET /procedures | ODR | `include_inactive?` | `[{id, name, default_price, default_sessions, default_minutes, follow_up_days?, active}]` |
| POST /procedures, PATCH /procedures/{id} | O | `name, default_price, default_sessions, default_minutes, follow_up_days?, active` | Procedure |
| POST /jobs | ODR | `patient_id, procedure_id, tooth?, dentist_id?, discount (0; >0 owner only), checkup_session_id?, checkup_skip_reason?` (exactly one of the last two) | Job |
| PATCH /jobs/{id}/discount | O | `discount` | Job |
| POST /jobs/{id}/complete | OD | | Job |
| POST /jobs/{id}/cancel | OD | | Job |
| GET /checkups/to-assign | ODR | `from` date | finished checkups with no treatment yet `[{id, patient_id, full_name, complaint, notes?, dentist, starts_at}]` (`notes` shown to all roles here: the desk needs the dentist's advice) |

## Schedule
| Route | Who | Body / query | Returns |
|---|---|---|---|
| GET /schedule/day | ODR | `branch_id, day` | `[Visit]` ordered by time |
| GET /schedule/free-slots | ODR | `branch_id, dentist_id, day, days (0-30), minutes, limit (max 100)` | `[{starts_at, ends_at, chair_id}]` (never in the past) |
| POST /schedule/check | ODR | `branch_id, patient_id, dentist_id, chair_id, starts_at, ends_at, ignore_visit_id?` | `[{problem, visit_id?, starts_at, ends_at}]`, problem: dentist_busy, chair_busy, patient_busy, time_off |
| POST /visits | ODR | `branch_id, patient_id, dentist_id, chair_id, kind, starts_at, ends_at, source (phone\|walk_in), complaint? (checkup), job_ids? (treatment, at least 1), override_reason?` | Visit |
| GET /visits/{id} | ODR | | Visit |
| PATCH /visits/{id}/time | ODR | `starts_at, ends_at, dentist_id, chair_id, override_reason?` | Visit |
| PATCH /visits/{id}/status | ODR | `status: confirmed\|arrived\|completed\|no_show` | Visit |
| POST /visits/{id}/cancel | ODR | `reason` | Visit |
| PUT /visits/{id}/notes | OD | `notes` | Visit |
| PUT, DELETE /visits/{id}/jobs/{job_id} | ODR | | Visit |
| GET /visits/unmarked | ODR | | past visits never marked `[{id, starts_at, full_name, phone}]` |
| GET /visits/reminders | ODR | `day` | `[{id, starts_at, full_name, phone}]` |

**Visit** `{id, branch_id, patient_id, patient, phone, medical_alerts?, dentist_id, dentist, chair_id, chair, kind, complaint?, starts_at, ends_at, status, jobs: [{id, procedure, tooth?}], override_reason?, cancel_reason?, notes? (null for R)}`
Status flow: booked → confirmed / arrived / no_show / cancelled; confirmed → arrived / no_show / cancelled; arrived → completed / cancelled; no_show → arrived.

## Money
| Route | Who | Body / query | Returns |
|---|---|---|---|
| POST /payments | OR | `branch_id, method (cash\|card\|bank_transfer\|mobile_wallet), reference?, request_key?, lines: [{job_id, amount}]` (one patient; not more than each balance) | Receipt |
| GET /receipts/{receipt_no} | OR | | Receipt |
| GET /payments | OR | `branch_id, day` | `[Payment]` |
| POST /payments/{id}/void | O | `reason` | 204 |
| POST /refunds | O | `branch_id, job_id, amount, method, reason, request_key?` (not more than paid) | Receipt |
| GET /dues | OR | | `[{patient_id, full_name, phone, owed}]` |
| GET /expenses | OR | `branch_id, day` | `[{id, category, description?, amount, method}]` |
| POST /expenses | OR | `branch_id, category (lab\|material\|salary\|rent\|utility\|equipment\|other), description?, amount, method, spent_on` | `{id}` |
| GET /reports/daily | OR | `branch_id, day` | `{money: [{method, money_in, money_out, net}], visits: [{status, visits}], closing?: Closing}` |
| POST /cash-closings | OR | `branch_id, day, opening_cash, counted_cash, note?` | Closing `{expected_cash, counted_cash, difference}` |
| GET /reports/monthly | O | | `[{month "YYYY-MM", income, expense, profit}]` |

`request_key`: 16-64 random letters, digits or dashes. Sending the same key again returns the first receipt and saves nothing new.

**Payment** `{id, receipt_no, patient_id, patient, procedure, amount (negative = refund), method, paid_at, voided (bool), void_reason?}`
**Receipt** `{receipt_no, paid_at, patient, clinic, method, lines: [{procedure, tooth?, amount, balance}], total}`

## Follow-ups and admin
| Route | Who | Body / query | Returns |
|---|---|---|---|
| GET /followups/due | ODR | `day?` (today) | `[{id, reason: follow_up\|recall\|dues, due_on, patient_id, full_name, phone, procedure?}]` |
| POST /followups | ODR | `patient_id, job_id?, due_on, reason` | `{id}` |
| POST /followups/queue-dues | OR | | `{created}` |
| POST /followups/{id}/close | ODR | `status: done\|cancelled, outcome?` | 204 |
| GET /reports/pilot | O | `from, to` dates | `{visits, completed, no_shows, cancelled, overrides, refusals: [{code, count}]}` |
| GET /export/patients.csv, /export/payments.csv | O | | CSV download |
| GET /audit | O | `table, row_id` | `[{at, action, by?, actor, old_row?, new_row?}]` |
| GET /health | anyone | | `{ok: true}` |

## Patient portal
A patient opens a private link, with no password: `https://<site>/my#<token>`. The token sits after `#`, so it never reaches server logs. The page swaps it for a short cookie and removes it from the address bar.

**Token** `<patient_id>.<version>.<expires_unix>.<signature>`; signature = unpadded base64url HMAC-SHA256 over `portal:<patient_id>.<version>.<expires_unix>` with the server secret `DENTAL_PORTAL_SECRET` (32+ characters; without it the portal is off). It lasts 60 days. "Replace link" raises the patient's version, so older links and their open sessions stop working.

**Portal settings** (per clinic): `{portal_enabled, move_mode: "self"|"request"|"off", cancel_mode: "self"|"request"|"off", change_cutoff_hours (0-168), reminder_hours (1-168)}`. Defaults: `true, "self", "self", 24, 24`.
- `self`: the patient does it alone. `request`: staff must accept. `off`: the patient must call.
- **Cut-off:** a visit starting in less than `change_cutoff_hours` cannot be changed or requested in the portal; the page says to call the clinic. A new time must also be at least that far ahead.
- The server enforces all of this; the page only reflects it.

| Route | Who | Body / query | Returns |
|---|---|---|---|
| GET /settings/portal | ODR | | Portal settings |
| PUT /settings/portal | O | all five fields | Portal settings |
| POST /patients/{id}/portal-link | ODR | `replace` (false) | `{url, expires_on}` |
| GET /change-requests | ODR | | waiting ones, soonest visit first `[{id, kind: move\|cancel, wanted_start?, message?, visit: Visit}]` |
| POST /change-requests/{id}/accept | ODR | `starts_at?, ends_at?, chair_id?, reply?` (a move uses `wanted_start` unless a time is given; every clash rule applies) | Visit |
| POST /change-requests/{id}/decline | ODR | `reply?` | 204 |
| POST /portal/session | anyone, rate limited | `token` | PortalHome, and sets cookie `dental_portal` (HttpOnly, SameSite=Strict, path `/api/v1/portal`, 1 hour) |
| GET /portal/me | patient | | PortalHome |
| GET /portal/visits/{id}/slots | patient | `from` date, `days` more days after it (max 14) | `[{starts_at, ends_at}]`: same dentist, branch and length, 30-minute steps, at most 60 days ahead |
| POST /portal/visits/{id}/move | patient | `starts_at`, `message?` | PortalHome; moves it (`self`) or files a request (`request`) |
| POST /portal/visits/{id}/cancel | patient | `message?` | PortalHome; cancels it or files a request |
| DELETE /portal/requests/{id} | patient | | PortalHome |

**PortalHome** `{patient: first name only, clinic: {name, branches: [{name, address?, phone?}]}, settings: {move_mode, cancel_mode, change_cutoff_hours}, upcoming: [PortalVisit], past: [PortalVisit] (last 10)}`
**PortalVisit** `{id, kind, starts_at, ends_at, status, dentist, branch, branch_phone?, treatments: [name], can_move, can_cancel, change_deadline, request?: {id, kind, wanted_start?}}`
Never shown in the portal: phone, email, notes, complaint, medical alerts, money, or anyone else's name.
Patient changes are written with actor `patient`, and staff see them in the visit's history. Staff routes reject the portal cookie, and portal routes reject the staff cookie.

## Control
Our own page, `/admin`, to look after every clinic's plan. Its login has nothing to do with a clinic: own table, own cookie `dental_control` (sent only to these routes, 12 hours), made with `python -m app.cli create-admin`. Only here does the API show clinic ids. It never shows patients.

| Route | Who | Body | Returns |
|---|---|---|---|
| POST /control/login | anyone, rate limited | `username, password` | `{username}`, and sets the cookie |
| POST /control/logout | admin | | 204 |
| GET /control/clinics | admin | | `[ClinicRow]` |
| PUT /control/clinics/{id}/plan | admin | `tier` (small letters), `paid_until` (date or null = no end), `grace_days` (0-60) | ClinicRow. To pause: yesterday and 0 days |
| POST /control/clinics/{id}/reset-owner | admin | | `{username, temporary_password}`, shown once; the owner is signed out and must choose a new one |
| GET /control/signup | admin | | `{open}` |
| PUT /control/signup | admin | `open` | `{open}` |

**ClinicRow** `{id, name, created_at, tier, paid_until?, grace_days, status, owner?, username?, phone?, email?, last_login?}` with the first active owner.
Every change is kept in `control_log`.
