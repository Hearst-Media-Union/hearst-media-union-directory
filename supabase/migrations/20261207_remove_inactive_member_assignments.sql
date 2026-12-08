-- Keep the member status and assignment cleanup in one database transaction.
create or replace function public.remove_inactive_member_assignments()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.member_committees where member_id = new.id;
  delete from public.leadership_assignments where member_id = new.id;
  return new;
end;
$$;

revoke all on function public.remove_inactive_member_assignments() from public;

create trigger trg_remove_inactive_member_assignments
after update of is_active on public.members
for each row
when (new.is_active = false)
execute function public.remove_inactive_member_assignments();
