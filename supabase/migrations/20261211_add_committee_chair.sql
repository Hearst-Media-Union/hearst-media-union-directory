alter table public.member_committees
  add column is_chair boolean not null default false;
