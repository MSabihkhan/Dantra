-- Run once on a database made before 2026-12-26: staff get an email address, for the morning email.
begin immediate;
alter table core_staff add column email text;
-- The owner's address is the one the clinic signed up with.
update core_staff set email = (select email from signup_signups where clinic_id = core_staff.clinic_id)
where id in (select min(id) from core_staff where role = 'owner' group by clinic_id);
drop trigger platform_audit_staff;
create trigger platform_audit_staff after update on core_staff
begin
  insert into platform_audit_log (clinic_id, table_name, row_id, action, old_row, new_row, user_id, actor)
  select new.clinic_id, 'core_staff', new.id, 'UPDATE',
         json_object('full_name', old.full_name, 'email', old.email, 'role', old.role, 'takes_patients', old.takes_patients, 'active', old.active),
         json_object('full_name', new.full_name, 'email', new.email, 'role', new.role, 'takes_patients', new.takes_patients, 'active', new.active),
         user_id, actor from platform_context;
end;
commit;
