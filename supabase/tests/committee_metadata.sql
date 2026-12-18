-- Run only in an empty disposable PostgreSQL database.
begin;
create table public.committees (id integer primary key, name text not null);
insert into public.committees values (1, 'New Member Committee'), (2, 'Social Committee'), (3, 'Custom Committee'), (4, 'Area Captain');
\ir ../migrations/20261218_add_committee_metadata.sql

do $$
begin
  if not exists (select 1 from public.committees where id = 1 and abbreviation = 'NMC' and color = 'pink' and display_order = 0)
    or not exists (select 1 from public.committees where id = 2 and abbreviation = 'SOC' and color = 'teal')
    or not exists (select 1 from public.committees where id = 3 and abbreviation is null and color = 'neutral')
    or not exists (select 1 from public.committees where id = 4 and abbreviation = 'AC' and color = 'neutral') then
    raise exception 'Existing committee settings were not preserved';
  end if;
end $$;
insert into public.committees (id, name) values (5, 'New committee');
update public.committees set name = 'Renamed', abbreviation = 'NMC2', color = 'blue', display_order = 3 where id = 1;
do $$
begin
  if not exists (select 1 from public.committees where id = 1 and name = 'Renamed' and abbreviation = 'NMC2' and color = 'blue' and display_order = 3)
    or not exists (select 1 from public.committees where id = 5 and abbreviation is null and color = 'neutral' and display_order = 0) then
    raise exception 'Metadata changes or defaults failed';
  end if;
  begin
    update public.committees set color = 'invalid' where id = 1;
    raise exception 'Invalid color was accepted';
  exception when check_violation then null; end;
  begin
    update public.committees set display_order = -1 where id = 1;
    raise exception 'Invalid display order was accepted';
  exception when check_violation then null; end;
  begin
    update public.committees set abbreviation = '   ' where id = 1;
    raise exception 'Blank abbreviation was accepted';
  exception when check_violation then null; end;
end $$;
rollback;
