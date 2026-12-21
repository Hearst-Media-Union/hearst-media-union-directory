-- Run only in an empty disposable PostgreSQL database.
begin;
create role committee_test_member;
create table public.committees (id integer primary key, name text not null);
create table public.member_committees (id integer primary key, committee_id integer references public.committees(id), is_chair boolean not null);
insert into public.committees values (1, 'Active'), (2, 'Another');
insert into public.member_committees values (1, 1, true), (2, 1, false);
\ir ../migrations/20261219_archive_committees.sql

do $$ begin
  if exists (select 1 from public.committees where is_archived) then
    raise exception 'Existing committees must remain active';
  end if;
end $$;
insert into public.committees (id, name) values (3, 'New');
update public.committees set is_archived = true where id = 1;
do $$ begin
  if not exists (select 1 from public.committees where id = 3 and not is_archived)
    or exists (select 1 from public.committees where id = 1 and not is_archived)
    or (select count(*) from public.member_committees where committee_id = 1) <> 2
    or not exists (select 1 from public.member_committees where id = 1 and is_chair) then
    raise exception 'Archive must retain memberships and chair roles';
  end if;
end $$;
update public.committees set is_archived = false where id = 1;
do $$ begin
  if not exists (select 1 from public.committees where id = 1 and not is_archived)
    or (select count(*) from public.member_committees where committee_id = 1) <> 2
    or not exists (select 1 from public.member_committees where id = 1 and is_chair) then
    raise exception 'Restore must preserve memberships and chair roles';
  end if;
end $$;
-- Model the existing admin-only UPDATE policy and verify that the new column is covered.
alter table public.committees enable row level security;
grant select, update on public.committees to committee_test_member;
create policy committee_test_read on public.committees for select to committee_test_member using (true);
create policy committee_test_update on public.committees for update to committee_test_member using (false) with check (false);
set local role committee_test_member;
update public.committees set is_archived = true where id = 1;
reset role;
do $$ begin
  if (select is_archived from public.committees where id = 1) then
    raise exception 'Non-admin must not be able to archive committees';
  end if;
end $$;
rollback;
