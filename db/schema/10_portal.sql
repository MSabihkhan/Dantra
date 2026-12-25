-- Module: portal (a patient's private link, no password). Depends on: core, patients, platform.

-- What patients may do online. Every clinic gets a row with these defaults.
create table portal_settings (
  clinic_id           integer primary key references core_clinics(id),
  portal_enabled      integer not null default 1 check (portal_enabled in (0,1)),
  move_mode           text not null default 'self' check (move_mode in ('self','request','off')),
  cancel_mode         text not null default 'self' check (cancel_mode in ('self','request','off')),
  change_cutoff_hours integer not null default 24 check (change_cutoff_hours between 0 and 168),
  reminder_hours      integer not null default 24 check (reminder_hours between 1 and 168)
) strict;

create trigger portal_settings_for_new_clinic after insert on core_clinics
begin
  insert into portal_settings (clinic_id) values (new.id);
end;

create trigger platform_audit_portal_settings after update on portal_settings
begin
  insert into platform_audit_log (clinic_id, table_name, row_id, action, old_row, new_row, user_id, actor)
  select new.clinic_id, 'portal_settings', new.clinic_id, 'UPDATE',
         json_object('portal_enabled', old.portal_enabled, 'move_mode', old.move_mode, 'cancel_mode', old.cancel_mode,
                     'change_cutoff_hours', old.change_cutoff_hours, 'reminder_hours', old.reminder_hours),
         json_object('portal_enabled', new.portal_enabled, 'move_mode', new.move_mode, 'cancel_mode', new.cancel_mode,
                     'change_cutoff_hours', new.change_cutoff_hours, 'reminder_hours', new.reminder_hours),
         user_id, actor from platform_context;
end;

-- The version inside a patient's link. No row = version 1. Raising it stops every older link.
create table portal_links (
  clinic_id  integer not null,
  patient_id integer primary key,
  version    integer not null check (version > 0),
  foreign key (clinic_id, patient_id) references patient_patients (clinic_id, id)
) strict;

-- An opened link. Only the hash is stored; it stops working when the link is replaced.
create table portal_sessions (
  id           integer primary key,
  clinic_id    integer not null,
  patient_id   integer not null,
  link_version integer not null,
  token_hash   text not null unique,
  created_at   text not null default (datetime('now','+5 hours')),
  expires_at   text not null,
  foreign key (clinic_id, patient_id) references patient_patients (clinic_id, id)
) strict;
