-- Module: catalog (what the clinic offers). Depends on: core.

create table catalog_procedures (
  id               integer primary key,
  clinic_id        integer not null references core_clinics(id),
  name             text not null,
  category         text,
  default_price    integer not null check (default_price >= 0),
  default_sessions integer not null default 1 check (default_sessions > 0),
  default_minutes  integer not null default 30 check (default_minutes > 0),  -- sizes the calendar slot
  follow_up_days   integer check (follow_up_days > 0),                       -- empty = no follow-up
  active           integer not null default 1 check (active in (0,1)),       -- retire, don't delete
  unique (clinic_id, id),
  unique (clinic_id, name)
) strict;
