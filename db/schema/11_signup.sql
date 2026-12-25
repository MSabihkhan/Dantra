-- Module: signup (clinics that registered themselves). Depends on: core.
-- The owner's phone is on core_staff; the email is only for us to reach them. Nothing is sent to it yet.

create table signup_signups (
  clinic_id  integer primary key references core_clinics(id),
  email      text not null,
  created_at text not null default (datetime('now','+5 hours'))
) strict;
