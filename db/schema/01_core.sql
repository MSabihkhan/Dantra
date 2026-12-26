-- Module: core (clinic, branches, staff). Depends on: nothing.
-- All times are clinic local time (Pakistan, UTC+5, no daylight saving). Money is whole rupees.

create table core_clinics (
  id          integer primary key,
  public_id   text not null unique default (lower(hex(randomblob(16)))),  -- what an outside billing system refers to
  name        text not null,
  timezone    text not null default 'Asia/Karachi',  -- used when we move to Postgres
  created_at  text not null default (datetime('now','+5 hours'))
) strict;

-- What the clinic pays for. The status (active / grace / read_only) is computed by the app, never stored.
create table core_subscriptions (
  clinic_id   integer primary key references core_clinics(id),
  tier        text not null default 'pilot',
  paid_until  text check (paid_until = date(paid_until)),  -- empty = no end date
  grace_days  integer not null default 7 check (grace_days >= 0),
  limits      text not null default '{}' check (json_valid(limits))  -- stored only, not enforced yet
) strict;

create trigger core_clinic_gets_subscription after insert on core_clinics
begin
  insert into core_subscriptions (clinic_id) values (new.id);
end;

create table core_branches (
  id          integer primary key,
  clinic_id   integer not null references core_clinics(id),
  name        text not null,
  address     text,
  phone       text,
  unique (clinic_id, id)
) strict;

-- Login and passwords are in 09_auth.sql, not here.
create table core_staff (
  id              integer primary key,
  clinic_id       integer not null references core_clinics(id),
  full_name       text not null,
  phone           text,
  email           text,  -- the morning email goes here (addons/appointment_emails)
  role            text not null check (role in ('owner','dentist','receptionist')),
  takes_patients  integer not null default 0 check (takes_patients in (0,1)),  -- owners often treat too
  active          integer not null default 1 check (active in (0,1)),
  unique (clinic_id, id)
) strict;

-- Per-clinic running numbers (patient file number, receipt number).
create table core_counters (
  clinic_id  integer not null references core_clinics(id),
  name       text not null,
  last_no    integer not null default 0,
  primary key (clinic_id, name)
) strict;
