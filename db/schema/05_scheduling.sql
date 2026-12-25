-- Module: scheduling. Depends on: core, patients, clinical.
-- Date-times are 'YYYY-MM-DD HH:MM' text, so they compare correctly as strings.

create table sched_chairs (
  id         integer primary key,
  clinic_id  integer not null,
  branch_id  integer not null,
  name       text not null,
  active     integer not null default 1 check (active in (0,1)),
  unique (clinic_id, id),
  unique (clinic_id, branch_id, id),
  foreign key (clinic_id, branch_id) references core_branches (clinic_id, id)
) strict;

-- Weekly timetable. Several rows per day allow breaks (lunch, Jumma).
-- end_time <= start_time means the shift runs past midnight (Ramadan timings).
-- A seasonal change = close the old rows with valid_to and add new dated rows.
create table sched_working_hours (
  id         integer primary key,
  clinic_id  integer not null,
  branch_id  integer not null,
  dentist_id integer not null,
  weekday    integer not null check (weekday between 1 and 7),  -- 1 = Monday
  start_time text not null check (start_time = strftime('%H:%M', start_time)),
  end_time   text not null check (end_time = strftime('%H:%M', end_time)),
  valid_from text not null,
  valid_to   text,
  check (valid_to is null or valid_to >= valid_from),
  foreign key (clinic_id, branch_id)  references core_branches (clinic_id, id),
  foreign key (clinic_id, dentist_id) references core_staff (clinic_id, id)
) strict;
create index sched_hours_by_dentist on sched_working_hours (dentist_id, weekday);

-- Leave, holidays, broken chair. No dentist and no chair = whole branch closed.
create table sched_time_off (
  id         integer primary key,
  clinic_id  integer not null references core_clinics(id),
  branch_id  integer,          -- empty = every branch
  dentist_id integer,
  chair_id   integer,
  starts_at  text not null check (starts_at = strftime('%Y-%m-%d %H:%M', starts_at)),
  ends_at    text not null check (ends_at   = strftime('%Y-%m-%d %H:%M', ends_at)),
  reason     text not null,
  check (ends_at > starts_at),
  foreign key (clinic_id, branch_id)  references core_branches (clinic_id, id),
  foreign key (clinic_id, dentist_id) references core_staff (clinic_id, id),
  foreign key (clinic_id, chair_id)   references sched_chairs (clinic_id, id)
) strict;

-- A session is both the booking and the visit: the same row moves through the statuses.
-- A checkup looks at a complaint and has no jobs; a treatment visit lists its jobs in sched_session_jobs.
create table sched_sessions (
  id              integer primary key,
  clinic_id       integer not null,
  branch_id       integer not null,
  patient_id      integer not null,
  dentist_id      integer not null,
  chair_id        integer not null,
  kind            text not null check (kind in ('checkup','treatment')),
  complaint       text,   -- the problem in the patient's words; required for a checkup
  starts_at       text not null check (starts_at = strftime('%Y-%m-%d %H:%M', starts_at)),
  ends_at         text not null check (ends_at   = strftime('%Y-%m-%d %H:%M', ends_at)),
  status          text not null default 'booked' check (status in
                  ('booked','confirmed','arrived','completed','no_show','cancelled')),
  source          text not null default 'phone' check (source in
                  ('phone','walk_in','whatsapp','online','ai_agent')),
  override_reason text check (override_reason is null or length(trim(override_reason)) > 0),
  cancel_reason   text,
  notes           text,   -- what was done at this visit
  created_by      integer,
  created_at      text not null default (datetime('now','+5 hours')),
  check (ends_at > starts_at),
  check (kind = 'treatment' or length(trim(coalesce(complaint, ''))) > 0),
  unique (clinic_id, id),
  unique (clinic_id, id, patient_id),
  foreign key (clinic_id, patient_id) references patient_patients (clinic_id, id),
  foreign key (clinic_id, branch_id, chair_id) references sched_chairs (clinic_id, branch_id, id),
  foreign key (clinic_id, dentist_id) references core_staff (clinic_id, id),
  foreign key (clinic_id, created_by) references core_staff (clinic_id, id)
) strict;
create index sched_sessions_by_day     on sched_sessions (clinic_id, branch_id, starts_at);
create index sched_sessions_by_dentist on sched_sessions (dentist_id, starts_at);
create index sched_sessions_by_chair   on sched_sessions (chair_id, starts_at);
create index sched_sessions_by_patient on sched_sessions (patient_id, starts_at);

-- One visit can cover several treatments, and one treatment can take several visits.
-- patient_id is repeated so the database can prove the job and the visit are the same person's.
create table sched_session_jobs (
  clinic_id  integer not null,
  session_id integer not null,
  job_id     integer not null,
  patient_id integer not null,
  primary key (session_id, job_id),
  foreign key (clinic_id, session_id, patient_id) references sched_sessions (clinic_id, id, patient_id),
  foreign key (clinic_id, job_id, patient_id)     references clinical_jobs (clinic_id, id, patient_id)
) strict;
create index sched_session_jobs_by_job on sched_session_jobs (job_id);

create trigger sched_session_job_insert before insert on sched_session_jobs
begin
  select raise(abort, 'job_not_open') where not exists (
    select 1 from clinical_jobs where id = new.job_id and status = 'open');
  select raise(abort, 'checkup_has_no_jobs') where exists (
    select 1 from sched_sessions where id = new.session_id and kind = 'checkup');
end;

-- ===== Checkup first =====
-- 1. A job needs a completed checkup (or a written reason).
-- 2. A treatment visit needs an open job (see sched_session_insert).
create trigger sched_job_needs_checkup before insert on clinical_jobs
  when new.checkup_skip_reason is null
begin
  select raise(abort, 'checkup_needed: complete a checkup first') where not exists (
    select 1 from sched_sessions
    where id = new.checkup_session_id and kind = 'checkup' and status = 'completed');
end;

create trigger sched_job_checkup_fixed before update of checkup_session_id, checkup_skip_reason on clinical_jobs
begin
  select raise(abort, 'the checkup behind a job cannot be changed');
end;

create trigger sched_session_kind_fixed before update of kind on sched_sessions
  when new.kind is not old.kind
begin
  select raise(abort, 'a checkup cannot become a treatment visit, or the reverse');
end;

-- ===== Clash rules =====
-- Inserting a row into this view checks a proposed slot; nothing is stored.
-- Both the insert and the update trigger use it, so the rules are written once.
create view sched_slot_check as
  select id, clinic_id, branch_id, patient_id, dentist_id, chair_id,
         starts_at, ends_at, override_reason, 0 as is_new_time
  from sched_sessions;

create trigger sched_slot_rules instead of insert on sched_slot_check
begin
  -- [start, end): 10:00-10:30 and 10:30-11:00 do not clash.
  select raise(abort, 'chair_clash') where exists (
    select 1 from sched_sessions s
    where s.chair_id = new.chair_id and s.id is not new.id
      and s.status not in ('cancelled','no_show')
      and s.starts_at < new.ends_at and s.ends_at > new.starts_at);

  select raise(abort, 'patient_clash') where exists (
    select 1 from sched_sessions s
    where s.patient_id = new.patient_id and s.id is not new.id
      and s.status not in ('cancelled','no_show')
      and s.starts_at < new.ends_at and s.ends_at > new.starts_at);

  -- Only the dentist rule can be overridden, and only with a written reason.
  select raise(abort, 'dentist_clash') where new.override_reason is null and exists (
    select 1 from sched_sessions s
    where s.dentist_id = new.dentist_id and s.id is not new.id
      and s.status not in ('cancelled','no_show')
      and s.starts_at < new.ends_at and s.ends_at > new.starts_at);

  -- Leave, holiday and working hours are checked when a time is new or changed.
  select raise(abort, 'not_a_dentist') where new.is_new_time = 1 and not exists (
    select 1 from core_staff
    where id = new.dentist_id and takes_patients = 1 and active = 1);

  select raise(abort, 'time_off') where new.is_new_time = 1 and exists (
    select 1 from sched_time_off t
    where t.clinic_id = new.clinic_id
      and (t.branch_id  is null or t.branch_id  = new.branch_id)
      and (t.dentist_id is null or t.dentist_id = new.dentist_id)
      and (t.chair_id   is null or t.chair_id   = new.chair_id)
      and t.starts_at < new.ends_at and t.ends_at > new.starts_at);

  -- The visit must fit inside one shift that started that day or the evening before.
  select raise(abort, 'outside_hours')
  where new.is_new_time = 1 and new.override_reason is null and not exists (
    select 1
    from (select date(new.starts_at) as day
          union all select date(new.starts_at, '-1 day')) d
    join sched_working_hours h
      on h.clinic_id = new.clinic_id and h.branch_id = new.branch_id
     and h.dentist_id = new.dentist_id
     and h.weekday = (cast(strftime('%w', d.day) as integer) + 6) % 7 + 1
     and d.day >= h.valid_from and (h.valid_to is null or d.day <= h.valid_to)
    where new.starts_at >= d.day || ' ' || h.start_time
      and new.ends_at <= (case when h.end_time <= h.start_time
                               then date(d.day, '+1 day') else d.day end) || ' ' || h.end_time);
end;

create trigger sched_session_insert before insert on sched_sessions
begin
  select raise(abort, 'bad_status: a new visit starts as booked or arrived')
  where new.status not in ('booked','arrived');
  select raise(abort, 'checkup_needed: this patient has no open treatment, book a checkup')
  where new.kind = 'treatment' and not exists (
    select 1 from clinical_jobs
    where clinic_id = new.clinic_id and patient_id = new.patient_id and status = 'open');
  insert into sched_slot_check
  values (new.id, new.clinic_id, new.branch_id, new.patient_id, new.dentist_id, new.chair_id,
          new.starts_at, new.ends_at, new.override_reason, 1);
end;

create trigger sched_session_status before update of status on sched_sessions
  when new.status is not old.status
begin
  select raise(abort, 'bad_status: that status change is not allowed')
  where not (
       (old.status = 'booked'    and new.status in ('confirmed','arrived','cancelled','no_show'))
    or (old.status = 'confirmed' and new.status in ('booked','arrived','cancelled','no_show'))
    or (old.status = 'arrived'   and new.status in ('completed','cancelled'))
    or (old.status = 'no_show'   and new.status = 'arrived'));
end;

-- Moving a visit (or reviving a no-show) runs every clash rule again.
create trigger sched_session_move before update on sched_sessions
  when new.status not in ('cancelled','no_show') and (
       new.starts_at  is not old.starts_at  or new.ends_at  is not old.ends_at
    or new.dentist_id is not old.dentist_id or new.chair_id is not old.chair_id
    or new.branch_id  is not old.branch_id  or new.patient_id is not old.patient_id
    or new.override_reason is not old.override_reason
    or old.status = 'no_show')
begin
  select raise(abort, 'bad_status: only a booked or confirmed visit can be moved')
  where (new.starts_at is not old.starts_at or new.ends_at is not old.ends_at
         or new.dentist_id is not old.dentist_id or new.chair_id is not old.chair_id)
    and (old.status not in ('booked','confirmed') or new.status <> 'booked');
  insert into sched_slot_check
  values (new.id, new.clinic_id, new.branch_id, new.patient_id, new.dentist_id, new.chair_id,
          new.starts_at, new.ends_at, new.override_reason,
          case when old.status = 'no_show' then 0 else 1 end);
end;

-- ===== Patient change requests =====
-- A patient asks; staff decide. A request never moves a visit or holds a slot by itself.
create table sched_change_requests (
  id           integer primary key,
  clinic_id    integer not null,
  session_id   integer not null,
  patient_id   integer not null,
  kind         text not null check (kind in ('move','cancel')),
  wanted_start text check (wanted_start = strftime('%Y-%m-%d %H:%M', wanted_start)),
  message      text,          -- "any evening after 6"
  status       text not null default 'pending' check (status in
               ('pending','accepted','declined','withdrawn')),
  reply        text,
  handled_by   integer,       -- empty when the patient withdrew it
  handled_at   text,
  created_at   text not null default (datetime('now','+5 hours')),
  check (kind = 'move' or wanted_start is null),
  foreign key (clinic_id, session_id, patient_id) references sched_sessions (clinic_id, id, patient_id),
  foreign key (clinic_id, handled_by) references core_staff (clinic_id, id)
) strict;
create unique index sched_one_pending_request on sched_change_requests (session_id) where status = 'pending';

create trigger sched_request_insert before insert on sched_change_requests
begin
  select raise(abort, 'visit_not_changeable') where not exists (
    select 1 from sched_sessions where id = new.session_id and status in ('booked','confirmed'));
end;

create trigger sched_request_answer before update on sched_change_requests
begin
  select raise(abort, 'request_already_answered') where old.status <> 'pending';
end;

-- ===== For the screens and the pilot report =====
create view sched_visits as
select s.id, s.clinic_id, s.branch_id, s.patient_id, p.full_name as patient, p.phone, p.medical_alerts,
       s.dentist_id, d.full_name as dentist, s.chair_id, c.name as chair, s.kind, s.complaint,
       s.starts_at, s.ends_at, s.status, s.override_reason, s.cancel_reason, s.notes,
       (select group_concat(pr.name || coalesce(' ' || j.tooth, ''), ', ')
          from sched_session_jobs sj
          join clinical_jobs j on j.id = sj.job_id
          join catalog_procedures pr on pr.id = j.procedure_id
         where sj.session_id = s.id) as treatments,
       (select json_group_array(json_object('id', j.id, 'procedure', pr.name, 'tooth', j.tooth))
          from sched_session_jobs sj
          join clinical_jobs j on j.id = sj.job_id
          join catalog_procedures pr on pr.id = j.procedure_id
         where sj.session_id = s.id) as jobs
from sched_sessions s
join sched_chairs c on c.id = s.chair_id
join core_staff d on d.id = s.dentist_id
join patient_patients p on p.id = s.patient_id;

-- One row per booking the rules refused. Written after the refused transaction has rolled back.
create table sched_refusals (
  id          integer primary key,
  clinic_id   integer not null references core_clinics(id),
  code        text not null,
  refused_at  text not null default (datetime('now','+5 hours'))
) strict;
create index sched_refusals_by_time on sched_refusals (clinic_id, refused_at);
