#!/bin/sh
# Every night from cron: a checked copy of the database, kept 14 days, on this same server.
# Copies outside the server are the daily Lightsail snapshots (7 days, whole disk with the X-rays).
set -e
docker exec dental python -m app.cli backup /data/backups
docker exec dental find /data/backups -name 'dental-*.db' -mtime +14 -delete
