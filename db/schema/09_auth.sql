-- Module: auth (staff logins). Depends on: core.
-- Passwords and tokens are stored only as hashes.

create table auth_users (
  id                   integer primary key,
  clinic_id            integer not null,
  staff_id             integer not null,
  username             text not null unique check (username = lower(trim(username)) and username <> ''),  -- unique across all clinics
  password_hash        text not null,       -- Argon2
  must_change_password integer not null default 1 check (must_change_password in (0,1)),
  failed_tries         integer not null default 0,
  locked_until         text,
  two_step_secret      text,
  two_step_enabled     integer not null default 0 check (two_step_enabled in (0,1)),
  two_step_last_step   integer,             -- the last code used, so it cannot be used twice
  external_auth_id     text unique,         -- for a future outside login service
  created_at           text not null default (datetime('now','+5 hours')),
  check (two_step_enabled = 0 or two_step_secret is not null),
  unique (clinic_id, id),
  unique (clinic_id, staff_id),
  foreign key (clinic_id, staff_id) references core_staff (clinic_id, id)
) strict;

create table auth_tokens (
  id          integer primary key,
  clinic_id   integer not null,
  user_id     integer not null,
  token_hash  text not null unique,         -- sha256; the token itself is only in the browser
  created_at  text not null default (datetime('now','+5 hours')),
  expires_at  text not null,
  revoked     integer not null default 0 check (revoked in (0,1)),
  foreign key (clinic_id, user_id) references auth_users (clinic_id, id)
) strict;
create index auth_tokens_by_user on auth_tokens (user_id);
