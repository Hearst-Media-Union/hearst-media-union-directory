alter table public.committees
  add column abbreviation text,
  add column color text not null default 'neutral',
  add column display_order integer not null default 0,
  add constraint committee_abbreviation_length check (abbreviation is null or (length(trim(abbreviation)) between 1 and 24)),
  add constraint committee_color_valid check (color in ('neutral', 'yellow', 'blue', 'mint', 'pink', 'orange', 'light-blue', 'purple', 'teal')),
  add constraint committee_display_order_valid check (display_order between 0 and 999999);

-- Preserve the labels and colors previously assigned in the directory code.
update public.committees set
  abbreviation = case name
    when 'New Member Committee' then 'NMC'
    when 'Social Committee' then 'SOC'
    when 'Comms Committee' then 'COMM'
    when 'Equity Committee' then 'EQ'
    when 'Chaos Committee' then 'CHA'
    when 'Labor Management Committee' then 'LMC'
    when 'Area Captain' then 'AC'
    when 'Brand Steward' then 'BS'
    else null end,
  color = case name
    when 'New Member Committee' then 'pink'
    when 'Social Committee' then 'teal'
    when 'Comms Committee' then 'orange'
    when 'Equity Committee' then 'purple'
    when 'Chaos Committee' then 'light-blue'
    when 'Labor Management Committee' then 'blue'
    when 'Brand Steward' then 'mint'
    else 'neutral' end;
