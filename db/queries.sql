-- SQL for every v1 feature. :names are values the app passes in.
-- Each "-- name:" block is one statement; db/test.py runs all of them.
-- Every write runs inside a transaction:  BEGIN IMMEDIATE; set_actor; ...; COMMIT;

-- ===== Setup =====

-- name: set_actor | Who is doing this (for the audit log)
update platform_context set user_id = :user, actor = :actor where id = 1;

-- name: create_clinic | New clinic
insert into core_clinics (name) values (:name) returning id;

-- name: create_branch | New branch
insert into core_branches (clinic_id, name, address, phone)
values (:clinic, :name, :address, :phone) returning id;

-- name: create_staff | Add a staff member
insert into core_staff (clinic_id, full_name, phone, email, role, takes_patients)
values (:clinic, :name, :phone, :email, :role, :takes_patients) returning id;

-- name: add_signup | Contact email of a clinic that registered itself
insert into signup_signups (clinic_id, email) values (:clinic, :email) returning clinic_id;

-- name: list_clinics | All clinics with their plan, first active owner and last login (only for us, never a clinic)
select c.id, c.public_id, c.name, c.created_at, s.tier, s.paid_until, s.grace_days, s.limits,
       o.id as owner_id, o.full_name as owner, o.phone, u.username, n.email,
       (select max(created_at) from auth_tokens where clinic_id = c.id) as last_login
from core_clinics c join core_subscriptions s on s.clinic_id = c.id
left join core_staff o on o.id = (select min(id) from core_staff where clinic_id = c.id and role = 'owner' and active = 1)
left join auth_users u on u.staff_id = o.id
left join signup_signups n on n.clinic_id = c.id
order by c.id;

-- name: clinic_name | The clinic's name
select name from core_clinics where id = :clinic;

-- name: set_subscription | Change a clinic's plan (only for us, never a clinic)
update core_subscriptions set tier = :tier, paid_until = :paid_until, grace_days = :grace_days, limits = :limits
where clinic_id = :clinic returning clinic_id;

-- name: list_branches | Branches
select id, name, address, phone from core_branches where clinic_id = :clinic order by id;

-- name: get_branch | One branch
select id, name, address, phone from core_branches where clinic_id = :clinic and id = :branch;

-- name: update_branch | Edit a branch
update core_branches set name = :name, address = :address, phone = :phone
where clinic_id = :clinic and id = :branch returning id;

-- name: list_staff | Staff with their usernames
select s.id, s.full_name, s.phone, s.email, s.role, s.takes_patients, s.active, u.username
from core_staff s left join auth_users u on u.staff_id = s.id
where s.clinic_id = :clinic order by s.active desc, s.full_name;

-- name: get_staff | One staff member
select s.id, s.full_name, s.phone, s.email, s.role, s.takes_patients, s.active, u.username
from core_staff s left join auth_users u on u.staff_id = s.id
where s.clinic_id = :clinic and s.id = :staff;

-- name: update_staff | Edit or deactivate a staff member
update core_staff set full_name = :full_name, phone = :phone, email = :email, role = :role,
                      takes_patients = :takes_patients, active = :active
where clinic_id = :clinic and id = :staff returning id;

-- name: active_owners | How many owners can still log in
select count(*) as owners from core_staff where clinic_id = :clinic and role = 'owner' and active = 1;

-- name: create_chair | Add a chair
insert into sched_chairs (clinic_id, branch_id, name) values (:clinic, :branch, :name) returning id;

-- name: list_chairs | Chairs, all or for one :branch
select id, branch_id, name, active from sched_chairs
where clinic_id = :clinic and (:branch is null or branch_id = :branch) order by branch_id, id;

-- name: get_chair | One chair
select id, branch_id, name, active from sched_chairs where clinic_id = :clinic and id = :chair;

-- name: update_chair | Rename or retire a chair
update sched_chairs set name = :name, active = :active
where clinic_id = :clinic and id = :chair returning id;

-- name: create_procedure | Add to the price list
insert into catalog_procedures (clinic_id, name, default_price, default_sessions, default_minutes, follow_up_days, active)
values (:clinic, :name, :price, :sessions, :minutes, :follow_up_days, :active) returning id;

-- name: list_procedures | Price list (:include_inactive = 1 shows retired ones too)
select id, name, default_price, default_sessions, default_minutes, follow_up_days, active
from catalog_procedures where clinic_id = :clinic and (active = 1 or :include_inactive) order by name;

-- name: get_procedure | One line of the price list
select id, name, default_price, default_sessions, default_minutes, follow_up_days, active
from catalog_procedures where clinic_id = :clinic and id = :procedure;

-- name: update_procedure | Edit the price list; jobs already assigned keep their price
update catalog_procedures
set name = :name, default_price = :price, default_sessions = :sessions, default_minutes = :minutes,
    follow_up_days = :follow_up_days, active = :active
where clinic_id = :clinic and id = :procedure returning id;

-- name: add_working_hours | Timetable row (weekday 1 = Monday)
insert into sched_working_hours (clinic_id, branch_id, dentist_id, weekday, start_time, end_time, valid_from)
values (:clinic, :branch, :dentist, :weekday, :from_time, :to_time, :valid_from) returning id;

-- name: end_working_hours | Retire a timetable after :last_day (e.g. before Ramadan)
update sched_working_hours set valid_to = :last_day
where clinic_id = :clinic and dentist_id = :dentist and branch_id = :branch
  and valid_from <= :last_day and (valid_to is null or valid_to > :last_day) returning id;

-- name: delete_working_hours | Drop timetable rows that would start on or after :valid_from
delete from sched_working_hours
where clinic_id = :clinic and dentist_id = :dentist and branch_id = :branch and valid_from >= :valid_from
returning id;

-- name: list_working_hours | Current and future timetable, all or for one :dentist
select id, dentist_id, branch_id, weekday, start_time, end_time, valid_from, valid_to
from sched_working_hours
where clinic_id = :clinic and (:dentist is null or dentist_id = :dentist)
  and (valid_to is null or valid_to >= :today)
order by dentist_id, valid_from, weekday, start_time;

-- ===== Patient records =====

-- name: next_number | Next file or receipt number (:counter = 'patient' or 'receipt')
insert into core_counters (clinic_id, name, last_no) values (:clinic, :counter, 1)
on conflict (clinic_id, name) do update set last_no = last_no + 1
returning last_no;

-- name: create_patient | Register a patient
insert into patient_patients (clinic_id, patient_no, full_name, phone, email, gender, date_of_birth, address,
                              medical_alerts, contact_consent)
values (:clinic, :patient_no, :name, :phone, :email, :gender, :date_of_birth, :address, :alerts, :consent)
returning id, patient_no;

-- name: get_patient | One patient
select id, patient_no, full_name, phone, email, gender, date_of_birth, address, medical_alerts, contact_consent,
       created_at
from patient_patients where clinic_id = :clinic and id = :patient;

-- name: search_patients | Find by any word of the name, file number or :phone digits; an exact file number comes first
select id, patient_no, full_name, phone, medical_alerts
from patient_patients
where clinic_id = :clinic
  and (phone like '%' || :phone || '%' or cast(patient_no as text) = :text
       or full_name like :text || '%' escape '\' or full_name like '% ' || :text || '%' escape '\')
order by cast(patient_no as text) = :text desc, full_name limit 20;

-- name: update_patient | Edit a patient
update patient_patients
set full_name = :name, phone = :phone, email = :email, gender = :gender, date_of_birth = :date_of_birth, address = :address,
    medical_alerts = :alerts, contact_consent = :consent
where clinic_id = :clinic and id = :patient returning id;

-- name: add_patient_file | Attach an X-ray or photo
insert into patient_files (clinic_id, patient_id, kind, storage_key, note, uploaded_by)
values (:clinic, :patient, :kind, :storage_key, :note, :staff) returning id;

-- name: list_patient_files | A patient's X-rays, photos and documents
select id, kind, note, uploaded_at from patient_files
where clinic_id = :clinic and patient_id = :patient order by id desc;

-- name: get_file | Where one file is stored
select id, storage_key from patient_files where clinic_id = :clinic and id = :file;

-- name: patient_visit_list | A patient's visits for the staff screen
select id, kind, starts_at, ends_at, status, dentist, treatments, complaint, notes
from sched_visits where clinic_id = :clinic and patient_id = :patient order by starts_at desc;

-- name: patient_history | Full treatment history
select j.id as job_id, pr.name as procedure, j.tooth, j.status as job_status,
       s.id as session_id, s.starts_at, s.status as visit_status, s.notes, st.full_name as dentist
from clinical_jobs j
join catalog_procedures pr on pr.id = j.procedure_id
left join sched_session_jobs sj on sj.job_id = j.id
left join sched_sessions s on s.id = sj.session_id
left join core_staff st on st.id = s.dentist_id
where j.clinic_id = :clinic and j.patient_id = :patient
order by j.id desc, s.starts_at;

-- ===== Dental chart and jobs =====

-- name: add_tooth_finding | Chart a tooth
insert into clinical_tooth_findings (clinic_id, patient_id, tooth, surface, condition, note, noted_by)
values (:clinic, :patient, :tooth, :surface, :condition, :note, :staff) returning id;

-- name: dental_chart | Latest finding and work for each tooth
with teeth as (
  select tooth from clinical_tooth_findings where clinic_id = :clinic and patient_id = :patient
  union
  select tooth from clinical_jobs where clinic_id = :clinic and patient_id = :patient and tooth is not null)
select t.tooth,
       (select f.condition from clinical_tooth_findings f
         where f.patient_id = :patient and f.tooth = t.tooth order by f.id desc limit 1) as condition,
       (select group_concat(pr.name || ' (' || j.status || ')', ', ')
          from clinical_jobs j join catalog_procedures pr on pr.id = j.procedure_id
         where j.patient_id = :patient and j.tooth = t.tooth) as work
from teeth t order by t.tooth;

-- name: create_job | Assign treatment from a completed :checkup (or give :skip_reason); price is copied from the list
insert into clinical_jobs (clinic_id, patient_id, procedure_id, tooth, dentist_id,
                           agreed_price, discount, planned_sessions,
                           checkup_session_id, checkup_skip_reason)
select :clinic, :patient, p.id, :tooth, :dentist, p.default_price, :discount, p.default_sessions,
       :checkup, :skip_reason
from catalog_procedures p where p.clinic_id = :clinic and p.id = :procedure
returning id, agreed_price, discount, planned_sessions;

-- name: checkups_to_assign | Checkups finished on :day or later with no treatment assigned yet
select s.id, s.patient_id, p.full_name, s.complaint, s.notes, d.full_name as dentist, s.starts_at
from sched_sessions s
join patient_patients p on p.id = s.patient_id
join core_staff d on d.id = s.dentist_id
where s.clinic_id = :clinic and s.kind = 'checkup' and s.status = 'completed' and s.starts_at >= :day
  and not exists (select 1 from clinical_jobs j where j.checkup_session_id = s.id)
order by s.starts_at;

-- name: job_progress | "2 of 3 sessions done"
select * from bill_job_details where clinic_id = :clinic and patient_id = :patient order by id;

-- name: get_job | One treatment with its progress and balance
select * from bill_job_details where clinic_id = :clinic and id = :job;

-- name: set_discount | Owner changes the discount
update clinical_jobs set discount = :discount where clinic_id = :clinic and id = :job returning id;

-- name: cancel_job | Stop a treatment; money already paid stays as credit until refunded
update clinical_jobs set status = 'cancelled'
where clinic_id = :clinic and id = :job and status = 'open' returning id;

-- name: complete_job | Finish treatment; the follow-up is created automatically
update clinical_jobs set status = 'done'
where clinic_id = :clinic and id = :job and status = 'open' returning id;

-- ===== Schedule and clash resolution =====

-- name: find_conflicts | Check a slot BEFORE saving; returns every problem
select k.problem, s.id as session_id, s.starts_at, s.ends_at
from sched_sessions s
join (select 'dentist_busy' as problem union all select 'chair_busy' union all select 'patient_busy') k
  on (k.problem = 'dentist_busy' and s.dentist_id = :dentist)
  or (k.problem = 'chair_busy'   and s.chair_id   = :chair)
  or (k.problem = 'patient_busy' and s.patient_id = :patient)
where s.clinic_id = :clinic and s.status not in ('cancelled','no_show')
  and s.id is not :ignore_session
  and s.starts_at < :end and s.ends_at > :start
union all
select 'time_off', null, t.starts_at, t.ends_at from sched_time_off t
where t.clinic_id = :clinic
  and (t.branch_id  is null or t.branch_id  = :branch)
  and (t.dentist_id is null or t.dentist_id = :dentist)
  and (t.chair_id   is null or t.chair_id   = :chair)
  and t.starts_at < :end and t.ends_at > :start;

-- name: free_slots | Free times for a dentist, from :day for :days more days (0 = that day only), never before :now, one start every :step minutes
-- To move a visit, :ignore_session is that visit and :patient also skips the patient's other visits; else both are null.
with recursive
days(day) as (
  select :day
  union all
  select date(day, '+1 day') from days where day < date(:day, '+' || :days || ' days')),
shifts(start_at, end_at) as (
  select d.day || ' ' || h.start_time,
         (case when h.end_time <= h.start_time then date(d.day, '+1 day') else d.day end)
           || ' ' || h.end_time
  from days d
  join sched_working_hours h
    on h.clinic_id = :clinic and h.branch_id = :branch and h.dentist_id = :dentist
   and h.weekday = (cast(strftime('%w', d.day) as integer) + 6) % 7 + 1
   and d.day >= h.valid_from and (h.valid_to is null or d.day <= h.valid_to)),
slots(slot_start, slot_end, shift_end) as (
  select start_at, strftime('%Y-%m-%d %H:%M', start_at, '+' || :minutes || ' minutes'), end_at
  from shifts
  union all
  select strftime('%Y-%m-%d %H:%M', slot_start, '+' || :step || ' minutes'),
         strftime('%Y-%m-%d %H:%M', slot_end, '+' || :step || ' minutes'), shift_end
  from slots where slot_end < shift_end)
select s.slot_start, s.slot_end, min(c.id) as chair_id
from slots s
join sched_chairs c on c.clinic_id = :clinic and c.branch_id = :branch and c.active = 1
where s.slot_end <= s.shift_end and s.slot_start >= :now
  and not exists (
    select 1 from sched_sessions x
    where x.clinic_id = :clinic and (x.dentist_id = :dentist or x.chair_id = c.id or x.patient_id = :patient)
      and x.id is not :ignore_session
      and x.status not in ('cancelled','no_show')
      and x.starts_at < s.slot_end and x.ends_at > s.slot_start)
  and not exists (
    select 1 from sched_time_off t
    where t.clinic_id = :clinic
      and (t.branch_id  is null or t.branch_id  = :branch)
      and (t.dentist_id is null or t.dentist_id = :dentist)
      and (t.chair_id   is null or t.chair_id   = c.id)
      and t.starts_at < s.slot_end and t.ends_at > s.slot_start)
group by s.slot_start, s.slot_end
order by s.slot_start
limit :limit;

-- name: visit_length | Minutes needed for the chosen treatments; :jobs = '[1,2]'
select sum(pr.default_minutes) as minutes
from clinical_jobs j join catalog_procedures pr on pr.id = j.procedure_id
where j.clinic_id = :clinic and j.id in (select value from json_each(:jobs));

-- name: book_session | Book a checkup (needs :complaint) or a treatment visit (needs an open job)
insert into sched_sessions (clinic_id, branch_id, patient_id, dentist_id, chair_id, kind, complaint,
                            starts_at, ends_at, source, override_reason, created_by)
values (:clinic, :branch, :patient, :dentist, :chair, :kind, :complaint, :start, :end, :source, :override_reason, :staff)
returning id;

-- name: add_visit_jobs | Treatments for a visit, in the same transaction as the booking; :jobs = '[1,2]'
insert into sched_session_jobs (clinic_id, session_id, job_id, patient_id)
select s.clinic_id, s.id, j.value, s.patient_id
from sched_sessions s, json_each(:jobs) j
where s.clinic_id = :clinic and s.id = :session
returning job_id;

-- name: remove_visit_job | Take a treatment off a visit (not done that day, or added by mistake)
delete from sched_session_jobs
where clinic_id = :clinic and session_id = :session and job_id = :job
returning job_id;

-- name: reschedule_session | Move a visit; every clash is re-checked (an old override does not carry over)
update sched_sessions
set starts_at = :start, ends_at = :end, dentist_id = :dentist, chair_id = :chair, status = 'booked',
    override_reason = :override_reason
where clinic_id = :clinic and id = :session and status in ('booked','confirmed') returning id, status;

-- name: set_session_status | confirmed / arrived / completed / no_show
update sched_sessions set status = :status where clinic_id = :clinic and id = :session
returning id, status;

-- name: cancel_session | Cancel and free the slot
update sched_sessions set status = 'cancelled', cancel_reason = :reason
where clinic_id = :clinic and id = :session returning id;

-- name: save_visit_notes | Dentist's notes
update sched_sessions set notes = :notes where clinic_id = :clinic and id = :session returning id;

-- name: day_calendar | One day at one branch
select * from sched_visits
where clinic_id = :clinic and branch_id = :branch
  and starts_at >= :day and starts_at < date(:day, '+1 day')
order by starts_at, chair;

-- name: get_visit | One visit with its treatments
select * from sched_visits where clinic_id = :clinic and id = :session;

-- name: add_refusal | Count a booking the rules refused (own transaction)
insert into sched_refusals (clinic_id, code) values (:clinic, :code) returning id;

-- name: add_time_off | Leave, holiday, broken chair
insert into sched_time_off (clinic_id, branch_id, dentist_id, chair_id, starts_at, ends_at, reason)
values (:clinic, :branch, :dentist, :chair, :start, :end, :reason) returning id;

-- name: list_time_off | Leave and closures not over before :day
select t.id, t.branch_id, t.dentist_id, d.full_name as dentist, t.chair_id, c.name as chair,
       t.starts_at, t.ends_at, t.reason
from sched_time_off t
left join core_staff d on d.id = t.dentist_id
left join sched_chairs c on c.id = t.chair_id
where t.clinic_id = :clinic and t.ends_at > :day order by t.starts_at;

-- name: delete_time_off | Leave cancelled
delete from sched_time_off where clinic_id = :clinic and id = :time_off returning id;

-- name: visits_hit_by_time_off | Booked visits that now need moving
select s.id, s.starts_at, p.full_name, p.phone, d.full_name as dentist
from sched_time_off t
join sched_sessions s
  on s.clinic_id = t.clinic_id
 and (t.branch_id  is null or s.branch_id  = t.branch_id)
 and (t.dentist_id is null or s.dentist_id = t.dentist_id)
 and (t.chair_id   is null or s.chair_id   = t.chair_id)
 and s.starts_at < t.ends_at and s.ends_at > t.starts_at
join patient_patients p on p.id = s.patient_id
join core_staff d on d.id = s.dentist_id
where t.clinic_id = :clinic and t.id = :time_off and s.status in ('booked','confirmed')
order by s.starts_at;

-- name: unmarked_visits | Past visits nobody marked arrived or no-show
select s.id, s.starts_at, p.full_name, p.phone
from sched_sessions s join patient_patients p on p.id = s.patient_id
where s.clinic_id = :clinic and s.status in ('booked','confirmed') and s.ends_at < :now
order by s.starts_at;

-- name: reminder_list | Who to remind about visits on :day
select s.id, s.starts_at, p.full_name, p.phone, p.language
from sched_sessions s join patient_patients p on p.id = s.patient_id
where s.clinic_id = :clinic and p.contact_consent = 1 and s.status = 'booked'
  and date(s.starts_at) = :day
order by s.starts_at;

-- ===== What the patient sees and asks for =====
-- :patient comes from the patient's secure link, never from the request.

-- name: patient_visits | "My visits": checkups and treatments, with any waiting request
select s.id, s.kind, s.starts_at, s.ends_at, s.status, s.branch_id, b.name as branch, b.phone as branch_phone,
       s.dentist_id, d.full_name as dentist,
       (select group_concat(pr.name || coalesce(' ' || j.tooth, ''), ', ')
          from sched_session_jobs sj
          join clinical_jobs j on j.id = sj.job_id
          join catalog_procedures pr on pr.id = j.procedure_id
         where sj.session_id = s.id) as treatments,
       (select json_group_array(pr.name)
          from sched_session_jobs sj
          join clinical_jobs j on j.id = sj.job_id
          join catalog_procedures pr on pr.id = j.procedure_id
         where sj.session_id = s.id) as treatment_names,
       r.id as request_id, r.kind as request, r.wanted_start
from sched_sessions s
join core_staff d on d.id = s.dentist_id
join core_branches b on b.id = s.branch_id
left join sched_change_requests r on r.session_id = s.id and r.status = 'pending'
where s.clinic_id = :clinic and s.patient_id = :patient
order by s.starts_at desc;

-- name: request_change | Patient asks to move or cancel a visit; nothing moves yet
insert into sched_change_requests (clinic_id, session_id, patient_id, kind, wanted_start, message)
select clinic_id, id, patient_id, :kind, :wanted_start, :message
from sched_sessions where clinic_id = :clinic and id = :session and patient_id = :patient
returning id;

-- name: withdraw_request | Patient changes their mind
update sched_change_requests set status = 'withdrawn', handled_at = datetime('now','+5 hours')
where clinic_id = :clinic and id = :request and patient_id = :patient returning id;

-- name: open_requests | Requests waiting for staff, soonest visit first
select r.id, r.kind, r.wanted_start, r.message, s.id as session_id, s.starts_at, s.dentist_id, s.chair_id,
       p.full_name, p.phone
from sched_change_requests r
join sched_sessions s on s.id = r.session_id
join patient_patients p on p.id = r.patient_id
where r.clinic_id = :clinic and r.status = 'pending' and s.status in ('booked','confirmed')
order by s.starts_at;

-- name: get_request | One change request
select id, session_id, kind, wanted_start, message, status
from sched_change_requests where clinic_id = :clinic and id = :request;

-- name: close_visit_requests | The patient changed the visit alone, so a waiting request is no longer needed
update sched_change_requests set status = 'withdrawn', handled_at = datetime('now','+5 hours')
where clinic_id = :clinic and session_id = :session and patient_id = :patient and status = 'pending' returning id;

-- name: get_portal_settings | What patients may do online
select portal_enabled, move_mode, cancel_mode, change_cutoff_hours, reminder_hours
from portal_settings where clinic_id = :clinic;

-- name: save_portal_settings | Owner changes them
update portal_settings
set portal_enabled = :portal_enabled, move_mode = :move_mode, cancel_mode = :cancel_mode,
    change_cutoff_hours = :change_cutoff_hours, reminder_hours = :reminder_hours
where clinic_id = :clinic returning clinic_id;

-- name: get_link_version | The version a patient's link must carry (1 until it is first replaced)
select coalesce((select version from portal_links where clinic_id = :clinic and patient_id = :patient), 1) as version;

-- name: replace_link | Stop every older link and open session of a patient
insert into portal_links (clinic_id, patient_id, version) values (:clinic, :patient, 2)
on conflict (patient_id) do update set version = version + 1 returning version;

-- name: link_owner | Whose link this is, before the clinic is known; the signature was checked first
select p.clinic_id from patient_patients p
join portal_settings s on s.clinic_id = p.clinic_id
left join portal_links l on l.patient_id = p.id
where p.id = :patient and s.portal_enabled = 1 and coalesce(l.version, 1) = :version;

-- name: create_portal_session | Open a link (only the hash is stored)
insert into portal_sessions (clinic_id, patient_id, link_version, token_hash, expires_at)
values (:clinic, :patient, :version, :token_hash, :expires_at) returning id;

-- name: portal_session_user | Which patient a portal session belongs to; nothing if expired, replaced or switched off
select t.clinic_id, t.patient_id, b.paid_until, b.grace_days
from portal_sessions t
join portal_settings s on s.clinic_id = t.clinic_id
join core_subscriptions b on b.clinic_id = t.clinic_id
left join portal_links l on l.patient_id = t.patient_id
where t.token_hash = :token_hash and t.expires_at > :now and s.portal_enabled = 1
  and coalesce(l.version, 1) = t.link_version;

-- name: answer_request | accepted / declined; to accept, run reschedule_session or cancel_session in the same transaction
update sched_change_requests
set status = :status, reply = :reply, handled_by = :staff, handled_at = datetime('now','+5 hours')
where clinic_id = :clinic and id = :request returning id;

-- ===== Billing and finance =====

-- name: take_payment | One receipt, one or more jobs; :lines = '[{"job":1,"amount":5000}]'
insert into bill_payments (clinic_id, branch_id, job_id, receipt_no, amount, method, reference, received_by, paid_at)
select :clinic, :branch, value ->> 'job', :receipt_no, value ->> 'amount', :method, :reference, :staff, :paid_at
from json_each(:lines)
returning id, receipt_no, job_id, amount;

-- name: receipt_for_key | Was this payment or refund already saved?
select receipt_no from bill_request_keys where clinic_id = :clinic and request_key = :request_key;

-- name: remember_key | Saved with the payment, in the same transaction
insert into bill_request_keys (clinic_id, request_key, receipt_no) values (:clinic, :request_key, :receipt_no)
returning receipt_no;

-- name: refund | Money back, stored as a negative row
insert into bill_payments (clinic_id, branch_id, job_id, receipt_no, amount, method, note, received_by, paid_at)
values (:clinic, :branch, :job, :receipt_no, -(:amount), :method, :reason, :staff, :paid_at)
returning id, amount;

-- name: void_payment | Entry mistake
update bill_payments set voided_at = datetime('now','+5 hours'), voided_by = :staff, void_reason = :reason
where clinic_id = :clinic and id = :payment and voided_at is null returning id;

-- name: get_payment | One payment line
select * from bill_payment_details where clinic_id = :clinic and id = :payment;

-- name: day_payments | Payments taken at a branch on :day, voided ones included
select * from bill_payment_details
where clinic_id = :clinic and branch_id = :branch and date(paid_at) = :day order by paid_at, id;

-- name: patient_payments | Every payment of a patient, newest first
select * from bill_payment_details where clinic_id = :clinic and patient_id = :patient order by paid_at desc, id desc;

-- name: receipt | Print a receipt
select p.receipt_no, p.paid_at, pt.full_name, cl.name as clinic, pr.name as procedure, j.tooth, p.amount, p.method, b.balance
from bill_payments p
join clinical_jobs j on j.id = p.job_id
join catalog_procedures pr on pr.id = j.procedure_id
join patient_patients pt on pt.id = j.patient_id
join bill_job_balances b on b.job_id = j.id
join core_clinics cl on cl.id = p.clinic_id
where p.clinic_id = :clinic and p.receipt_no = :receipt_no and p.voided_at is null;

-- name: patient_statement | Bill / invoice for a patient
select b.job_id, pr.name as procedure, j.tooth, j.agreed_price, j.discount, b.net_price, b.paid, b.balance
from bill_job_balances b
join clinical_jobs j on j.id = b.job_id
join catalog_procedures pr on pr.id = j.procedure_id
where b.clinic_id = :clinic and b.patient_id = :patient
order by b.job_id;

-- name: outstanding_dues | Who owes money
select p.id, p.id as patient_id, p.full_name, p.phone, sum(b.balance) as owed
from bill_job_balances b join patient_patients p on p.id = b.patient_id
where b.clinic_id = :clinic and b.balance > 0
group by p.id order by owed desc;

-- name: add_expense | Record spending
insert into bill_expenses (clinic_id, branch_id, category, description, amount, method, spent_on, entered_by)
values (:clinic, :branch, :category, :description, :amount, :method, :day, :staff) returning id;

-- name: day_expenses | Spending at a branch on :day
select id, category, description, amount, method from bill_expenses
where clinic_id = :clinic and branch_id = :branch and spent_on = :day order by id;

-- name: daily_summary | Money in and out for a day, by method
with money as (
  select method, amount as money_in, 0 as money_out from bill_payments
  where clinic_id = :clinic and branch_id = :branch and voided_at is null and date(paid_at) = :day
  union all
  select method, 0, amount from bill_expenses
  where clinic_id = :clinic and branch_id = :branch and spent_on = :day)
select method, sum(money_in) as money_in, sum(money_out) as money_out,
       sum(money_in) - sum(money_out) as net
from money group by method order by method;

-- name: daily_visits | Visit counts for a day
select status, count(*) as visits from sched_sessions
where clinic_id = :clinic and branch_id = :branch and date(starts_at) = :day
group by status order by status;

-- name: close_cash_day | Count the drawer
insert into bill_cash_closings (clinic_id, branch_id, day, opening_cash, expected_cash, counted_cash, note, closed_by)
select :clinic, :branch, :day, :opening,
       :opening
       + coalesce((select sum(amount) from bill_payments
                   where clinic_id = :clinic and branch_id = :branch and method = 'cash'
                     and voided_at is null and date(paid_at) = :day), 0)
       - coalesce((select sum(amount) from bill_expenses
                   where clinic_id = :clinic and branch_id = :branch and method = 'cash'
                     and spent_on = :day), 0),
       :counted, :note, :staff
returning expected_cash, counted_cash, difference;

-- name: get_closing | The cash count of a day, if it was closed
select expected_cash, counted_cash, difference from bill_cash_closings
where clinic_id = :clinic and branch_id = :branch and day = :day;

-- name: monthly_profit | Income, expenses, profit by month
with money as (
  select strftime('%Y-%m', paid_at) as month, amount as income, 0 as expense
  from bill_payments where clinic_id = :clinic and voided_at is null
  union all
  select strftime('%Y-%m', spent_on), 0, amount from bill_expenses where clinic_id = :clinic)
select month, sum(income) as income, sum(expense) as expense, sum(income) - sum(expense) as profit
from money group by month order by month;

-- ===== Follow-ups =====

-- name: add_followup | Manual follow-up or recall
insert into followup_followups (clinic_id, patient_id, job_id, due_on, reason)
values (:clinic, :patient, :job, :due_on, :reason) returning id;

-- name: create_dues_followups | Queue a follow-up for every unpaid finished job
insert or ignore into followup_followups (clinic_id, patient_id, job_id, due_on, reason)
select clinic_id, patient_id, job_id, :due_on, 'dues'
from bill_job_balances where clinic_id = :clinic and status = 'done' and balance > 0
returning id;

-- name: due_followups | Today's call / message list
select f.id, f.reason, f.due_on, f.patient_id, p.full_name, p.phone, pr.name as procedure
from followup_followups f
join patient_patients p on p.id = f.patient_id
left join clinical_jobs j on j.id = f.job_id
left join catalog_procedures pr on pr.id = j.procedure_id
where f.clinic_id = :clinic and f.status = 'pending' and f.due_on <= :today
order by f.due_on;

-- name: get_followup | One follow-up
select id, status from followup_followups where clinic_id = :clinic and id = :followup;

-- name: close_followup | Mark handled
update followup_followups
set status = :status, outcome = :outcome, handled_by = :staff, handled_at = datetime('now','+5 hours')
where clinic_id = :clinic and id = :followup returning id;

-- ===== Audit, export, add-on hooks =====

-- name: record_history | Who changed this record
select a.at, a.action, a.user_id, s.full_name as by, a.actor, a.old_row, a.new_row
from platform_audit_log a left join core_staff s on s.id = a.user_id and s.clinic_id = a.clinic_id
where a.clinic_id = :clinic and a.table_name = :table and a.row_id = :row order by a.id;

-- name: pilot_visits | Visit counts between two dates
select count(*) as visits,
       count(*) filter (where status = 'completed') as completed,
       count(*) filter (where status = 'no_show')   as no_shows,
       count(*) filter (where status = 'cancelled') as cancelled,
       count(*) filter (where override_reason is not null) as overrides
from sched_sessions
where clinic_id = :clinic and starts_at >= :from_day and starts_at < date(:to_day, '+1 day');

-- name: pilot_refusals | Bookings refused between two dates, by reason
select code, count(*) as count from sched_refusals
where clinic_id = :clinic and refused_at >= :from_day and refused_at < date(:to_day, '+1 day')
group by code order by count desc, code;

-- name: export_patients | Data export (the app writes the rows to CSV)
select patient_no, full_name, phone, email, gender, date_of_birth, address, medical_alerts, created_at
from patient_patients where clinic_id = :clinic order by patient_no;

-- name: export_payments | Data export of money
select p.receipt_no, p.paid_at, pt.patient_no, pt.full_name, p.amount, p.method, p.voided_at
from bill_payments p
join clinical_jobs j on j.id = p.job_id
join patient_patients pt on pt.id = j.patient_id
where p.clinic_id = :clinic order by p.paid_at, p.id;

-- name: unsent_events | Add-on worker reads pending events
select id, event, payload from platform_outbox_events
where clinic_id = :clinic and processed_at is null and attempts < 5
order by id limit :limit;

-- name: ack_event | Mark delivered (:ok = 1) or count a failed try (:ok = 0)
update platform_outbox_events
set attempts = attempts + 1,
    processed_at = case when :ok = 1 then datetime('now','+5 hours') end
where clinic_id = :clinic and id = :event returning id;

-- ===== Logins =====
-- login_user and session_user run before the clinic is known; everything else is limited to :clinic.

-- name: create_user | Give a staff member a login
insert into auth_users (clinic_id, staff_id, username, password_hash, must_change_password)
values (:clinic, :staff, :username, :password_hash, :must_change) returning id;

-- name: login_user | Look up a username at login
select u.id as user_id, u.clinic_id, u.staff_id, s.role, s.active, u.password_hash, u.locked_until,
       u.two_step_enabled, u.two_step_secret
from auth_users u join core_staff s on s.id = u.staff_id
where u.username = :username;

-- name: session_user | Who a session token belongs to; nothing if expired, revoked or deactivated
select t.id as token_id, u.id as user_id, u.clinic_id, u.staff_id, s.role, u.must_change_password,
       b.paid_until, b.grace_days
from auth_tokens t
join auth_users u on u.id = t.user_id
join core_staff s on s.id = u.staff_id
join core_subscriptions b on b.clinic_id = u.clinic_id
where t.token_hash = :token_hash and t.revoked = 0 and t.expires_at > :now and s.active = 1;

-- name: user_profile | The logged-in person, their clinic and its plan
select u.staff_id, s.full_name, u.username, s.role, s.takes_patients, u.must_change_password, u.two_step_enabled,
       u.password_hash, u.two_step_secret, c.public_id, c.name as clinic, b.tier, b.paid_until, b.grace_days
from auth_users u
join core_staff s on s.id = u.staff_id
join core_clinics c on c.id = u.clinic_id
join core_subscriptions b on b.clinic_id = u.clinic_id
where u.clinic_id = :clinic and u.id = :user;

-- name: login_failed | Count a wrong try; the fifth one locks the login until :lock_until
update auth_users
set locked_until = case when failed_tries >= 4 then :lock_until else locked_until end,
    failed_tries = case when failed_tries >= 4 then 0 else failed_tries + 1 end
where clinic_id = :clinic and id = :user returning id;

-- name: login_succeeded | Forget earlier wrong tries
update auth_users set failed_tries = 0, locked_until = null where clinic_id = :clinic and id = :user returning id;

-- name: create_token | Start a session (only the hash is stored)
insert into auth_tokens (clinic_id, user_id, token_hash, expires_at)
values (:clinic, :user, :token_hash, :expires_at) returning id;

-- name: revoke_tokens | Sign a staff member out everywhere, except the session :keep
update auth_tokens set revoked = 1
where clinic_id = :clinic and revoked = 0 and id is not :keep
  and user_id = (select id from auth_users where clinic_id = :clinic and staff_id = :staff) returning id;

-- name: revoke_token | Log out this session
update auth_tokens set revoked = 1 where clinic_id = :clinic and id = :token returning id;

-- name: set_password | Staff member picks a new password
update auth_users set password_hash = :password_hash, must_change_password = 0
where clinic_id = :clinic and id = :user returning id;

-- name: reset_login | Owner sets a temporary password; also unlocks and turns 2-step off
update auth_users
set password_hash = :password_hash, must_change_password = 1, failed_tries = 0, locked_until = null,
    two_step_enabled = 0, two_step_secret = null, two_step_last_step = null
where clinic_id = :clinic and staff_id = :staff returning id;

-- name: set_two_step | Start (secret, off), enable (secret, on) or disable (no secret, off) 2-step login
update auth_users set two_step_secret = :secret, two_step_enabled = :enabled, two_step_last_step = null
where clinic_id = :clinic and id = :user returning id;

-- name: use_two_step_code | Mark a code's time step as used; returns nothing if it was used before
update auth_users set two_step_last_step = :step
where clinic_id = :clinic and id = :user and coalesce(two_step_last_step, -1) < :step returning id;

-- ===== Control (us, not a clinic) =====

-- name: save_admin | New admin login, or a new password for that username; also unlocks it
insert into control_admins (username, password_hash) values (:username, :password_hash)
on conflict (username) do update set password_hash = excluded.password_hash, failed_tries = 0, locked_until = null
returning id;

-- name: admin_login | Look up an admin at login
select id, username, password_hash, locked_until from control_admins where username = :username;

-- name: admin_session | Which admin a session token belongs to; nothing if expired or revoked
select t.id as token_id, a.id as admin_id, a.username
from control_tokens t join control_admins a on a.id = t.admin_id
where t.token_hash = :token_hash and t.revoked = 0 and t.expires_at > :now;

-- name: admin_failed | Count a wrong try; the fifth one locks the login until :lock_until
update control_admins
set locked_until = case when failed_tries >= 4 then :lock_until else locked_until end,
    failed_tries = case when failed_tries >= 4 then 0 else failed_tries + 1 end
where id = :admin returning id;

-- name: admin_succeeded | Forget the wrong tries
update control_admins set failed_tries = 0, locked_until = null where id = :admin returning id;

-- name: add_admin_token | Start an admin session (only the hash is stored)
insert into control_tokens (admin_id, token_hash, expires_at) values (:admin, :token_hash, :expires_at) returning id;

-- name: revoke_admin_tokens | Log out one session, or every session of the admin when :token is empty
update control_tokens set revoked = 1
where admin_id = :admin and (:token is null or id = :token) and revoked = 0 returning id;

-- name: signup_setting | Our sign-up switch; empty = as the server was started
select signup_open from control_settings where id = 1;

-- name: set_signup | Open or close sign-up for new clinics
update control_settings set signup_open = :open where id = 1 returning id;

-- name: add_control_log | Remember what an admin changed
insert into control_log (admin_id, clinic_id, action, detail) values (:admin, :about, :action, :detail) returning id;
