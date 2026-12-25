-- Module: follow-ups. Depends on: core, patients, catalog, clinical.

create table followup_followups (
  id         integer primary key,
  clinic_id  integer not null,
  patient_id integer not null,
  job_id     integer,
  due_on     text not null check (due_on = date(due_on)),
  reason     text not null check (reason in ('follow_up','recall','dues')),
  status     text not null default 'pending' check (status in ('pending','done','cancelled')),
  outcome    text,            -- "will come next week", "no answer"
  handled_by integer,
  handled_at text,
  created_at text not null default (datetime('now','+5 hours')),
  foreign key (clinic_id, patient_id) references patient_patients (clinic_id, id),
  foreign key (clinic_id, job_id, patient_id) references clinical_jobs (clinic_id, id, patient_id),
  foreign key (clinic_id, handled_by) references core_staff (clinic_id, id)
) strict;
create index followup_due on followup_followups (clinic_id, due_on) where status = 'pending';
create unique index followup_one_pending on followup_followups (job_id, reason)
  where status = 'pending';

-- Finishing a job stamps the time and queues the follow-up.
create trigger followup_after_job_done after update of status on clinical_jobs
  when new.status = 'done' and old.status <> 'done'
begin
  update clinical_jobs set completed_at = datetime('now','+5 hours') where id = new.id;
  insert or ignore into followup_followups (clinic_id, patient_id, job_id, due_on, reason)
  select new.clinic_id, new.patient_id, new.id,
         date('now', '+5 hours', '+' || p.follow_up_days || ' days'), 'follow_up'
  from catalog_procedures p
  where p.id = new.procedure_id and p.follow_up_days is not null;
end;
