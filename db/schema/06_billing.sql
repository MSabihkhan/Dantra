-- Module: billing and finance. Depends on: core, clinical.

-- Money received (negative = refund). Rows are never edited or deleted, only voided.
-- One handover of cash covering two jobs = two rows with the same receipt_no.
create table bill_payments (
  id          integer primary key,
  clinic_id   integer not null,
  branch_id   integer not null,
  job_id      integer not null,
  receipt_no  integer not null,
  amount      integer not null check (amount <> 0),
  method      text not null check (method in ('cash','card','bank_transfer','mobile_wallet')),
  reference   text,           -- bank / Easypaisa / JazzCash transaction id
  note        text,
  received_by integer not null,
  paid_at     text not null default (datetime('now','+5 hours')),
  voided_at   text,
  voided_by   integer,
  void_reason text,
  check ((voided_at is null) = (void_reason is null)),
  check (amount > 0 or note is not null),  -- a refund must say why
  unique (clinic_id, receipt_no, job_id),
  foreign key (clinic_id, branch_id)   references core_branches (clinic_id, id),
  foreign key (clinic_id, job_id)      references clinical_jobs (clinic_id, id),
  foreign key (clinic_id, received_by) references core_staff (clinic_id, id),
  foreign key (clinic_id, voided_by)   references core_staff (clinic_id, id)
) strict;
create index bill_payments_by_job on bill_payments (job_id);
create index bill_payments_by_day on bill_payments (clinic_id, paid_at);

-- The screen sends one random key per payment or refund. Sent again after a dropped connection,
-- the same key returns the first receipt instead of taking the money twice.
create table bill_request_keys (
  clinic_id   integer not null references core_clinics(id),
  request_key text not null,
  receipt_no  integer not null,
  primary key (clinic_id, request_key)
) strict;

create trigger bill_no_delete before delete on bill_payments
begin
  select raise(abort, 'payments cannot be deleted; void them');
end;

create trigger bill_no_edit before update on bill_payments
  when old.voided_at is not null
    or new.id is not old.id or new.clinic_id is not old.clinic_id
    or new.branch_id is not old.branch_id or new.job_id is not old.job_id
    or new.receipt_no is not old.receipt_no or new.amount is not old.amount
    or new.method is not old.method or new.reference is not old.reference
    or new.note is not old.note or new.received_by is not old.received_by
    or new.paid_at is not old.paid_at
begin
  select raise(abort, 'payments cannot be edited; void and enter again');
end;

create table bill_expenses (
  id          integer primary key,
  clinic_id   integer not null,
  branch_id   integer not null,
  category    text not null check (category in
              ('lab','material','salary','rent','utility','equipment','other')),
  description text,
  amount      integer not null check (amount > 0),
  method      text not null check (method in ('cash','card','bank_transfer','mobile_wallet')),
  spent_on    text not null check (spent_on = date(spent_on)),
  entered_by  integer not null,
  created_at  text not null default (datetime('now','+5 hours')),
  foreign key (clinic_id, branch_id)  references core_branches (clinic_id, id),
  foreign key (clinic_id, entered_by) references core_staff (clinic_id, id)
) strict;
create index bill_expenses_by_day on bill_expenses (clinic_id, spent_on);

-- End of day: what the drawer should hold against what was counted.
create table bill_cash_closings (
  id            integer primary key,
  clinic_id     integer not null,
  branch_id     integer not null,
  day           text not null,
  opening_cash  integer not null default 0,
  expected_cash integer not null,
  counted_cash  integer not null,
  difference    integer generated always as (counted_cash - expected_cash) stored,
  note          text,
  closed_by     integer not null,
  closed_at     text not null default (datetime('now','+5 hours')),
  unique (branch_id, day),
  foreign key (clinic_id, branch_id) references core_branches (clinic_id, id),
  foreign key (clinic_id, closed_by) references core_staff (clinic_id, id)
) strict;

-- Balances are calculated, never stored, so they cannot drift.
-- A cancelled job is owed nothing; to charge for partial work, lower the price and mark it done.
create view bill_job_balances as
select j.clinic_id, j.patient_id, j.id as job_id, j.status,
       case when j.status = 'cancelled' then 0 else j.agreed_price - j.discount end as net_price,
       coalesce(sum(p.amount), 0) as paid,
       case when j.status = 'cancelled' then 0 else j.agreed_price - j.discount end
         - coalesce(sum(p.amount), 0) as balance
from clinical_jobs j
left join bill_payments p on p.job_id = j.id and p.voided_at is null
group by j.id;

-- A job with its progress and its money, for the screens.
create view bill_job_details as
select j.id, j.clinic_id, j.patient_id, pr.name as procedure, j.tooth, j.dentist_id, d.full_name as dentist, j.status,
       j.planned_sessions, j.agreed_price, j.discount, pr.default_minutes as minutes,
       (select count(*) from sched_session_jobs sj join sched_sessions s on s.id = sj.session_id
         where sj.job_id = j.id and s.status = 'completed') as sessions_done,
       (select b.paid    from bill_job_balances b where b.job_id = j.id) as paid,
       (select b.balance from bill_job_balances b where b.job_id = j.id) as balance
from clinical_jobs j
join catalog_procedures pr on pr.id = j.procedure_id
left join core_staff d on d.id = j.dentist_id;

create view bill_payment_details as
select p.id, p.clinic_id, p.branch_id, p.job_id, p.receipt_no, j.patient_id, pt.full_name as patient,
       pr.name as procedure, p.amount, p.method, p.paid_at,
       p.voided_at is not null as voided, p.void_reason
from bill_payments p
join clinical_jobs j on j.id = p.job_id
join catalog_procedures pr on pr.id = j.procedure_id
join patient_patients pt on pt.id = j.patient_id;
