-- Run only in an empty disposable PostgreSQL database.
begin;
create table public.members (id uuid primary key, is_active boolean not null);
create table public.member_committees (id uuid primary key, member_id uuid not null references public.members(id));
create table public.leadership_assignments (id uuid primary key, member_id uuid not null references public.members(id));
\ir ../migrations/20261207_remove_inactive_member_assignments.sql

insert into public.members values
  ('00000000-0000-0000-0000-000000000001', true),
  ('00000000-0000-0000-0000-000000000002', true),
  ('00000000-0000-0000-0000-000000000003', true),
  ('00000000-0000-0000-0000-000000000004', true);
insert into public.member_committees values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002'),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003'),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000004');
insert into public.leadership_assignments values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003'),
  ('20000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000004');

-- The trigger must work when the status updater lacks assignment delete permissions.
create role cleanup_test_updater;
grant cleanup_test_updater to postgres;
grant usage on schema public to cleanup_test_updater;
grant select, update on public.members to cleanup_test_updater;
set local role cleanup_test_updater;
update public.members set is_active = false where id = '00000000-0000-0000-0000-000000000004';
reset role;
do $$
begin
  if exists (select 1 from public.member_committees where member_id = '00000000-0000-0000-0000-000000000004') or
     exists (select 1 from public.leadership_assignments where member_id = '00000000-0000-0000-0000-000000000004') then
    raise exception 'Cleanup failed for a status updater without delete permissions';
  end if;
end;
$$;

update public.members set is_active = false where id = '00000000-0000-0000-0000-000000000001';
update public.members set is_active = false where id = '00000000-0000-0000-0000-000000000001';
update public.members set is_active = true where id = '00000000-0000-0000-0000-000000000001';
update public.members set is_active = true where id = '00000000-0000-0000-0000-000000000002';
do $$
begin
  if exists (select 1 from public.member_committees where member_id = '00000000-0000-0000-0000-000000000001') or
     exists (select 1 from public.leadership_assignments where member_id = '00000000-0000-0000-0000-000000000001') then
    raise exception 'Assignments were not removed or were restored on reactivation';
  end if;
  if not exists (select 1 from public.member_committees where member_id = '00000000-0000-0000-0000-000000000002') or
     not exists (select 1 from public.leadership_assignments where member_id = '00000000-0000-0000-0000-000000000002') then
    raise exception 'Active member assignments were modified';
  end if;
end;
$$;

-- A deletion failure must roll back the status change and the other deletion.
create function public.test_reject_leadership_delete() returns trigger language plpgsql as $$
begin
  if old.member_id = '00000000-0000-0000-0000-000000000003' then
    raise exception 'synthetic deletion failure';
  end if;
  return old;
end;
$$;
create trigger test_reject_leadership_delete before delete on public.leadership_assignments
for each row execute function public.test_reject_leadership_delete();
do $$
begin
  begin
    update public.members set is_active = false where id = '00000000-0000-0000-0000-000000000003';
    raise exception 'Expected cleanup to fail';
  exception when raise_exception then
    if sqlerrm <> 'synthetic deletion failure' then raise; end if;
  end;
  if not (select is_active from public.members where id = '00000000-0000-0000-0000-000000000003') or
     not exists (select 1 from public.member_committees where member_id = '00000000-0000-0000-0000-000000000003') or
     not exists (select 1 from public.leadership_assignments where member_id = '00000000-0000-0000-0000-000000000003') then
    raise exception 'Failed cleanup did not roll back atomically';
  end if;
end;
$$;
rollback;
