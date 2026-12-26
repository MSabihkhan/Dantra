-- Module: platform (audit log and event outbox for future add-ons). Built on all the above.

-- SQLite has no session variables: the app writes who is acting at the start of each
-- write transaction. SQLite allows one writer at a time, so this is safe.
create table platform_context (
  id      integer primary key check (id = 1),
  user_id integer,
  actor   text not null default 'staff' check (actor in ('staff','patient','addon','ai_agent'))
) strict;
insert into platform_context (id) values (1);

create table platform_audit_log (
  id         integer primary key,
  clinic_id  integer not null,
  table_name text not null,
  row_id     integer not null,
  action     text not null,
  old_row    text,   -- JSON
  new_row    text,   -- JSON
  user_id    integer,
  actor      text not null,
  at         text not null default (datetime('now','+5 hours'))
) strict;
create index platform_audit_by_row on platform_audit_log (table_name, row_id);

create trigger platform_audit_session_new after insert on sched_sessions
begin
  insert into platform_audit_log (clinic_id, table_name, row_id, action, new_row, user_id, actor)
  select new.clinic_id, 'sched_sessions', new.id, 'INSERT',
         json_object('kind', new.kind, 'starts_at', new.starts_at, 'ends_at', new.ends_at, 'status', new.status,
                     'dentist_id', new.dentist_id, 'chair_id', new.chair_id,
                     'override_reason', new.override_reason),
         user_id, actor from platform_context;
end;

create trigger platform_audit_session after update on sched_sessions
begin
  insert into platform_audit_log (clinic_id, table_name, row_id, action, old_row, new_row, user_id, actor)
  select new.clinic_id, 'sched_sessions', new.id, 'UPDATE',
         json_object('starts_at', old.starts_at, 'ends_at', old.ends_at, 'status', old.status,
                     'dentist_id', old.dentist_id, 'chair_id', old.chair_id, 'notes', old.notes),
         json_object('starts_at', new.starts_at, 'ends_at', new.ends_at, 'status', new.status,
                     'dentist_id', new.dentist_id, 'chair_id', new.chair_id, 'notes', new.notes),
         user_id, actor from platform_context;
end;

create trigger platform_audit_visit_job_added after insert on sched_session_jobs
begin
  insert into platform_audit_log (clinic_id, table_name, row_id, action, new_row, user_id, actor)
  select new.clinic_id, 'sched_session_jobs', new.session_id, 'INSERT',
         json_object('job_id', new.job_id), user_id, actor from platform_context;
end;

create trigger platform_audit_visit_job_removed after delete on sched_session_jobs
begin
  insert into platform_audit_log (clinic_id, table_name, row_id, action, old_row, user_id, actor)
  select old.clinic_id, 'sched_session_jobs', old.session_id, 'DELETE',
         json_object('job_id', old.job_id), user_id, actor from platform_context;
end;

create trigger platform_audit_job_new after insert on clinical_jobs
begin
  insert into platform_audit_log (clinic_id, table_name, row_id, action, new_row, user_id, actor)
  select new.clinic_id, 'clinical_jobs', new.id, 'INSERT',
         json_object('agreed_price', new.agreed_price, 'discount', new.discount,
                     'checkup_session_id', new.checkup_session_id,
                     'checkup_skip_reason', new.checkup_skip_reason),
         user_id, actor from platform_context;
end;

create trigger platform_audit_job after update on clinical_jobs
begin
  insert into platform_audit_log (clinic_id, table_name, row_id, action, old_row, new_row, user_id, actor)
  select new.clinic_id, 'clinical_jobs', new.id, 'UPDATE',
         json_object('agreed_price', old.agreed_price, 'discount', old.discount, 'status', old.status),
         json_object('agreed_price', new.agreed_price, 'discount', new.discount, 'status', new.status),
         user_id, actor from platform_context;
end;

create trigger platform_audit_payment after update on bill_payments
begin
  insert into platform_audit_log (clinic_id, table_name, row_id, action, new_row, user_id, actor)
  select new.clinic_id, 'bill_payments', new.id, 'VOID',
         json_object('amount', new.amount, 'void_reason', new.void_reason),
         user_id, actor from platform_context;
end;

create trigger platform_audit_patient after update on patient_patients
begin
  insert into platform_audit_log (clinic_id, table_name, row_id, action, old_row, new_row, user_id, actor)
  select new.clinic_id, 'patient_patients', new.id, 'UPDATE',
         json_object('full_name', old.full_name, 'date_of_birth', old.date_of_birth, 'address', old.address,
                     'phone', old.phone, 'email', old.email, 'medical_alerts', old.medical_alerts, 'consent', old.contact_consent),
         json_object('full_name', new.full_name, 'date_of_birth', new.date_of_birth, 'address', new.address,
                     'phone', new.phone, 'email', new.email, 'medical_alerts', new.medical_alerts, 'consent', new.contact_consent),
         user_id, actor from platform_context;
end;

create trigger platform_audit_staff after update on core_staff
begin
  insert into platform_audit_log (clinic_id, table_name, row_id, action, old_row, new_row, user_id, actor)
  select new.clinic_id, 'core_staff', new.id, 'UPDATE',
         json_object('full_name', old.full_name, 'email', old.email, 'role', old.role, 'takes_patients', old.takes_patients, 'active', old.active),
         json_object('full_name', new.full_name, 'email', new.email, 'role', new.role, 'takes_patients', new.takes_patients, 'active', new.active),
         user_id, actor from platform_context;
end;

create trigger platform_audit_price after update on catalog_procedures
begin
  insert into platform_audit_log (clinic_id, table_name, row_id, action, old_row, new_row, user_id, actor)
  select new.clinic_id, 'catalog_procedures', new.id, 'UPDATE',
         json_object('name', old.name, 'default_price', old.default_price, 'active', old.active),
         json_object('name', new.name, 'default_price', new.default_price, 'active', new.active),
         user_id, actor from platform_context;
end;

-- Events are written in the same transaction as the change; a worker sends them later.
create table platform_outbox_events (
  id           integer primary key,
  clinic_id    integer not null,
  event        text not null,
  payload      text not null,  -- JSON
  created_at   text not null default (datetime('now','+5 hours')),
  processed_at text,
  attempts     integer not null default 0
) strict;
create index platform_unsent on platform_outbox_events (clinic_id, id) where processed_at is null;

create trigger platform_event_booked after insert on sched_sessions
begin
  insert into platform_outbox_events (clinic_id, event, payload)
  values (new.clinic_id, 'appointment.booked',
          json_object('session_id', new.id, 'patient_id', new.patient_id, 'starts_at', new.starts_at));
end;

create trigger platform_event_changed after update on sched_sessions
  when new.starts_at is not old.starts_at or new.dentist_id is not old.dentist_id
    or new.status is not old.status
begin
  insert into platform_outbox_events (clinic_id, event, payload)
  values (new.clinic_id,
          case when new.starts_at is not old.starts_at or new.dentist_id is not old.dentist_id
               then 'appointment.rescheduled' else 'appointment.' || new.status end,
          json_object('session_id', new.id, 'patient_id', new.patient_id, 'starts_at', new.starts_at));
end;

create trigger platform_event_change_requested after insert on sched_change_requests
begin
  insert into platform_outbox_events (clinic_id, event, payload)
  values (new.clinic_id, 'change.requested',
          json_object('request_id', new.id, 'session_id', new.session_id, 'patient_id', new.patient_id));
end;

create trigger platform_event_change_answered after update of status on sched_change_requests
begin
  insert into platform_outbox_events (clinic_id, event, payload)
  values (new.clinic_id, 'change.' || new.status,
          json_object('request_id', new.id, 'session_id', new.session_id, 'patient_id', new.patient_id));
end;

create trigger platform_event_payment after insert on bill_payments
begin
  insert into platform_outbox_events (clinic_id, event, payload)
  values (new.clinic_id, 'payment.received',
          json_object('payment_id', new.id, 'job_id', new.job_id, 'amount', new.amount));
end;

create trigger platform_event_job_done after update of status on clinical_jobs
  when new.status = 'done' and old.status <> 'done'
begin
  insert into platform_outbox_events (clinic_id, event, payload)
  values (new.clinic_id, 'treatment.completed',
          json_object('job_id', new.id, 'patient_id', new.patient_id));
end;
