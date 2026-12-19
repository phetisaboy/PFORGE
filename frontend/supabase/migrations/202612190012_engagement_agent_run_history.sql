-- Append-only, workspace-scoped history for PFORGE specialist review runs.
-- This stores review output only; it does not represent or record live target testing.

create table if not exists public.engagement_agent_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  run_type text not null default 'multi_agent_record_review'
    check (run_type = 'multi_agent_record_review'),
  status text not null default 'completed'
    check (status in ('completed', 'partial', 'failed')),
  result jsonb not null
    check (jsonb_typeof(result) = 'object' and pg_column_size(result) <= 131072),
  created_at timestamptz not null default now()
);

create index if not exists engagement_agent_runs_workspace_created_idx
  on public.engagement_agent_runs(workspace_id, created_at desc);

create index if not exists engagement_agent_runs_engagement_created_idx
  on public.engagement_agent_runs(engagement_id, created_at desc);

alter table public.engagement_agent_runs enable row level security;

drop policy if exists "Workspace members can read agent runs" on public.engagement_agent_runs;
create policy "Workspace members can read agent runs"
on public.engagement_agent_runs for select to authenticated
using (public.is_workspace_member(workspace_id));

drop policy if exists "Workspace editors can create agent runs" on public.engagement_agent_runs;
create policy "Workspace editors can create agent runs"
on public.engagement_agent_runs for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member'])
  and exists (
    select 1
    from public.engagements e
    where e.id = public.engagement_agent_runs.engagement_id
      and e.workspace_id = public.engagement_agent_runs.workspace_id
  )
);

-- Run history is append-only. No client update or delete permissions are granted.
revoke all privileges on table public.engagement_agent_runs from public, anon, authenticated;
grant select on table public.engagement_agent_runs to authenticated;
grant insert (id, workspace_id, engagement_id, created_by, run_type, status, result)
  on public.engagement_agent_runs to authenticated;
