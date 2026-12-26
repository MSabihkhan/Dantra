# Putting the clinic app online

**Now:** the app runs on the Lightsail server `dantra-1` in Mumbai, installed by hand from the files in `deploy/`. The Deploy button is not connected to it yet, so its last step stops with an error on purpose.

## The server today
Everything is in `/opt/dantra`: `compose.yml`, `Caddyfile`, `backup.sh`, `app.env` (the settings, only there) and `src` (the code). Log in with the key `dantra-lightsail`, user `ubuntu`.
- **Update by hand:** back up with `./backup.sh`, replace `src` with the new code, then `docker build -t dantra:local src && docker compose up -d`.
- **Emails:** the service `dental-emails` sends them. Its settings are in `email.env`, only on the server: the Gmail app password and `DENTAL_EMAIL_CLINICS`, the clinic numbers that may send (now `1`). After a change: `docker compose up -d emails`. To see problems: `docker logs dental-emails`.
- **Backups:** the database every night at 2 AM Pakistan time (14 days, on the server), and a snapshot of the whole server every night (7 days, outside it).

## What runs when
| File | Starts | Does |
|---|---|---|
| `.github/workflows/ci.yml` | On every pull request and every push to `main` | Runs all tests, builds the screens, then starts the app in a container and checks that it answers |
| `.github/workflows/deploy.yml` | Only when you press the button, only on `main` | Runs the same checks, stores the app as an *image* (a ready-to-run package) on GitHub, then puts it on the server (**to be filled in**) |

## What the server must have
- A **permanent disk** connected at `/data`. The database and X-rays are files there; without the disk they are lost at every deploy. User number `10001` must be allowed to write to it.
- **HTTPS**, passed on to port `8000` of the app. Do not open port 8000 to the internet.
- **Exactly one copy** running. Stop the old one before the new one starts; turn off autoscaling and "zero downtime" deploys.

## Settings
Add these **at the hosting company** (usually called "Environment variables" or "Secrets"), never in a file in this project.

| Name | Value |
|---|---|
| `DENTAL_PORTAL_SECRET` | 32 or more random characters. Make one with `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Keep it: if it changes, all patient links stop working |
| `DENTAL_SITE_URL` | The app's address, for example `https://app.example.com` |
| `DENTAL_SECURE_COOKIE` | `1` |
| `FORWARDED_ALLOW_IPS` | The internal address of the host's HTTPS proxy; ask the host. Without it everybody shares one login limit of 10 tries a minute. Use `*` only if nobody can reach port 8000 except through the proxy |

`DENTAL_DB_PATH` and `DENTAL_FILES_DIR` are already set to `/data/dental.db` and `/data/files`. Leave `DENTAL_SIGNUP` unset: it is off.

**On GitHub** there is nothing to add yet. When a host is chosen, its access key goes in the repository under **Settings > Secrets and variables > Actions**. The stored image is private, so the host also needs a GitHub token that may only read packages (`read:packages`).

## Back up before every deploy
Run these on the server. `dental` is the container's name; hosts without Docker commands offer a "console" where you run only the part after `dental`.

```sh
docker exec dental python -m app.cli backup /data/backups
docker cp dental:/data/backups/. ./backups
docker cp dental:/data/files/. ./files-backup
```
The first line copies the **database only**; the last one copies the X-rays and photos. Keep both somewhere other than this server. Do the same every day, not only before a deploy.

## Deploy
1. Back up.
2. If the change adds or alters tables, the existing database needs that SQL run once, by hand (the files in `deploy/updates/`). The app does **not** do it by itself. Check [DECISIONS.md](../DECISIONS.md) or ask the developer.
3. On GitHub: **Actions > Deploy > Run workflow**, branch `main`.
4. Wait for green, then open `https://<your address>/api/v1/health`. It must show `{"ok":true}`. Log in and open one patient.

First time only: `docker exec -it dental python -m app.cli create-clinic`. Never put the demo clinic online.

## Go back to the previous version
Every image keeps its own name, ending in the commit number: `ghcr.io/<owner>/<repository>:<commit>`. The name is on the summary page of each Deploy run.

1. Open **Actions > Deploy** and pick the last run that worked.
2. Open its job **Put it on the server** and press the re-run button on that job. This works for 30 days; after that, start the older image by name at the host.
3. If the bad version also changed the database, stop the app, put the backup in place of `/data/dental.db`, delete `/data/dental.db-wal` and `/data/dental.db-shm`, then start the older version. Anything saved since the backup is lost.

## Emails (optional, off)
The same image can send the appointment emails as a second process: `python addons/appointment_emails/run.py`, with the same `/data` disk and settings plus the `DENTAL_SMTP_...` and `DENTAL_EMAIL_CLINICS` ones. See its [README](../addons/appointment_emails/README.md).
