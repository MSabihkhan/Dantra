-- Module: clinical (jobs and dental chart). Depends on: core, patients, catalog.
-- One link points forward: a job names the checkup visit (05_scheduling) it came from.

-- A job = one procedure prescribed to one patient. It is also what the patient is billed for.
create table clinical_jobs (
  id               integer primary key,
  clinic_id        integer not null,
  patient_id       integer not null,
  procedure_id     integer not null,
  dentist_id       integer,
  tooth            text check (tooth glob '[1-4][1-8]' or tooth glob '[5-8][1-5]'),  -- FDI numbering
  agreed_price     integer not null check (agreed_price >= 0),
  discount         integer not null default 0,
  planned_sessions integer not null default 1 check (planned_sessions > 0),
  status           text not null default 'open' check (status in ('open','done','cancelled')),
  notes            text,
  -- Checkup first: every job names its completed checkup, or says why there was none here.
  checkup_session_id  integer,
  checkup_skip_reason text check (length(trim(checkup_skip_reason)) > 0),
  created_at       text not null default (datetime('now','+5 hours')),
  completed_at     text,
  check ((checkup_session_id is null) <> (checkup_skip_reason is null)),
  check (discount >= 0 and discount <= agreed_price),
  unique (clinic_id, id),
  unique (clinic_id, id, patient_id),  -- lets a session prove its patient matches its job
  foreign key (clinic_id, patient_id)   references patient_patients (clinic_id, id),
  foreign key (clinic_id, procedure_id) references catalog_procedures (clinic_id, id),
  foreign key (clinic_id, dentist_id)   references core_staff (clinic_id, id),
  foreign key (clinic_id, checkup_session_id, patient_id) references sched_sessions (clinic_id, id, patient_id)
) strict;
create index clinical_jobs_by_patient on clinical_jobs (patient_id);

-- Dental chart: what was seen on a tooth. Work done on a tooth is in jobs.
create table clinical_tooth_findings (
  id          integer primary key,
  clinic_id   integer not null,
  patient_id  integer not null,
  tooth       text not null check (tooth glob '[1-4][1-8]' or tooth glob '[5-8][1-5]'),
  surface     text,           -- M, O, D, B, L or a combination
  condition   text not null check (condition in
              ('caries','filled','crown','missing','root_canal','fracture','mobile','implant','other')),
  note        text,
  noted_by    integer,
  noted_at    text not null default (datetime('now','+5 hours')),
  foreign key (clinic_id, patient_id) references patient_patients (clinic_id, id),
  foreign key (clinic_id, noted_by)   references core_staff (clinic_id, id)
) strict;
create index clinical_findings_by_tooth on clinical_tooth_findings (patient_id, tooth);
