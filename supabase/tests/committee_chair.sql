-- Run only in an empty disposable PostgreSQL database.
begin;
create table public.member_committees (id uuid primary key, member_id uuid not null, committee_id uuid not null);
insert into public.member_committees values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001');
\ir ../migrations/20261211_add_committee_chair.sql
do $$
begin
  if exists (select 1 from public.member_committees where is_chair is distinct from false) then
    raise exception 'Existing memberships must default to non-chair';
  end if;
end;
$$;
update public.member_committees set is_chair = true where committee_id = '30000000-0000-0000-0000-000000000001';
do $$
begin
  if (select count(*) from public.member_committees where is_chair) <> 2 then
    raise exception 'Co-chairs should be supported';
  end if;
end;
$$;
update public.member_committees set is_chair = false where id = '10000000-0000-0000-0000-000000000001';
do $$
begin
  if (select count(*) from public.member_committees where is_chair) <> 1 then
    raise exception 'Removing one chair role must preserve the other';
  end if;
end;
$$;
rollback;
