-- Module: control (us, who sell the software: our own logins and switches). Depends on: core.
-- Nothing here belongs to a clinic, and no clinic login can reach it.

create table control_admins (
  id            integer primary key,
  username      text not null unique check (username = lower(trim(username)) and username <> ''),
  password_hash text not null,  -- Argon2
  failed_tries  integer not null default 0,
  locked_until  text,
  created_at    text not null default (datetime('now','+5 hours'))
) strict;

create table control_tokens (
  id         integer primary key,
  admin_id   integer not null references control_admins(id),
  token_hash text not null unique,  -- sha256; the token itself is only in the browser
  expires_at text not null,
  revoked    integer not null default 0 check (revoked in (0,1))
) strict;

create table control_settings (
  id          integer primary key check (id = 1),
  signup_open integer check (signup_open in (0,1))  -- empty = what the server was started with (DENTAL_SIGNUP)
) strict;
insert into control_settings (id) values (1);

-- What we changed, for when a clinic asks.
create table control_log (
  id        integer primary key,
  admin_id  integer not null references control_admins(id),
  clinic_id integer references core_clinics(id),
  action    text not null,
  detail    text not null default '{}' check (json_valid(detail)),
  at        text not null default (datetime('now','+5 hours'))
) strict;
