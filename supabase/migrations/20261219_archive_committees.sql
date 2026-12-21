-- Retain committee memberships and chair roles so restoration is reversible.
alter table public.committees
  add column is_archived boolean not null default false;
