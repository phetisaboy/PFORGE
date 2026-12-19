-- PFORGE workspace-scoped inventory records for repositories, domains,
-- supply-chain components, containers, knowledge and review notes.
-- Apply after migrations 001-003 in the dedicated PFORGE Supabase project.

create table if not exists public.module_records (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  module_key text not null check (module_key in (
    'pr-reviews', 'repositories', 'domains', 'perimeter',
    'asset-discovery', 'supply-chain', 'containers', 'knowledge', 'support'
  )),
  title text not null check (char_length(btrim(title)) between 1 and 180),
  detail text not null default '' check (char_length(detail) <= 4000),
  status text not null check (char_length(status) between 1 and 80),
  created_at timestamptz not null default now()
);

create index if not exists module_records_workspace_module_created_idx
  on public.module_records(workspace_id, module_key, created_at desc);

alter table public.module_records enable row level security;

create policy "Workspace members can read module records"
on public.module_records for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy "Workspace editors can create module records"
on public.module_records for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member'])
);

create policy "Workspace editors can update module records"
on public.module_records for update to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']))
with check (public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']));

create policy "Workspace admins can delete module records"
on public.module_records for delete to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

revoke all privileges on table public.module_records from anon, authenticated;
grant select on table public.module_records to authenticated;
grant insert (workspace_id, created_by, module_key, title, detail, status)
  on public.module_records to authenticated;
grant update (title, detail, status)
  on public.module_records to authenticated;
grant delete on table public.module_records to authenticated;
