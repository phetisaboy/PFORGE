-- PFORGE engagement records with workspace-level row security.
-- Apply after 202612160001_initial_workspace.sql and
-- 202612160002_harden_workspace_privileges.sql.

create table if not exists public.engagements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  status text not null default 'Active'
    check (status in ('Active', 'Paused', 'Completed')),
  data jsonb not null default '{}'::jsonb
    check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 262144),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists engagements_workspace_updated_idx
  on public.engagements(workspace_id, updated_at desc);

create index if not exists engagements_created_by_idx
  on public.engagements(created_by);

create or replace function public.set_engagement_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists set_engagements_updated_at on public.engagements;
create trigger set_engagements_updated_at
before update on public.engagements
for each row execute procedure public.set_engagement_updated_at();

alter table public.engagements enable row level security;

create policy "Workspace members can read engagements"
on public.engagements for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy "Editors can create engagements"
on public.engagements for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member'])
);

create policy "Editors can update engagements"
on public.engagements for update to authenticated
using (
  public.has_workspace_role(workspace_id, array['owner', 'admin', 'member'])
)
with check (
  public.has_workspace_role(workspace_id, array['owner', 'admin', 'member'])
);

create policy "Workspace admins can delete engagements"
on public.engagements for delete to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

revoke all privileges on table public.engagements from anon, authenticated;

grant select on table public.engagements to authenticated;
grant insert (workspace_id, created_by, name, status, data)
  on public.engagements to authenticated;
grant update (name, status, data)
  on public.engagements to authenticated;
grant delete on table public.engagements to authenticated;

revoke all privileges on function public.set_engagement_updated_at()
  from public, anon, authenticated;
