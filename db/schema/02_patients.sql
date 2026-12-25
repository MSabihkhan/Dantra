-- Module: patients. Depends on: core.

create table patient_patients (
  id               integer primary key,
  clinic_id        integer not null references core_clinics(id),
  patient_no       integer not null,               -- the number written on the file
  full_name        text not null,
  phone            text not null,                  -- NOT unique: families share a number
  email            text,
  gender           text check (gender in ('male','female','other')),
  date_of_birth    text,
  address          text,
  medical_alerts   text,                           -- allergies, diabetes, blood thinners...
  language         text not null default 'ur',
  contact_consent  integer not null default 0 check (contact_consent in (0,1)),
  created_at       text not null default (datetime('now','+5 hours')),
  unique (clinic_id, id),
  unique (clinic_id, patient_no)
) strict;
create index patient_by_phone on patient_patients (clinic_id, phone);
create index patient_by_name  on patient_patients (clinic_id, full_name collate nocase);

-- X-rays and photos. The file sits on disk or in cloud storage; this row only points at it.
create table patient_files (
  id          integer primary key,
  clinic_id   integer not null,
  patient_id  integer not null,
  kind        text not null check (kind in ('xray','photo','document')),
  storage_key text not null,
  note        text,
  uploaded_by integer,
  uploaded_at text not null default (datetime('now','+5 hours')),
  foreign key (clinic_id, patient_id)  references patient_patients (clinic_id, id),
  foreign key (clinic_id, uploaded_by) references core_staff (clinic_id, id)
) strict;
create index patient_files_by_patient on patient_files (patient_id);
