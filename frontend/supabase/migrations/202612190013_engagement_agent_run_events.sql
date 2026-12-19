-- Append-only event timeline for saved-record AI review runs.
-- Events are administrative review telemetry, not evidence of target activity.

create table if not exists public.engagement_agent_run_events (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  engagement_id uuid not null references public.engagements(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete restrict,
  event_type text not null check (event_type in (
    'run_started', 'stage_started', 'stage_completed', 'stage_failed',
    'run_completed', 'run_partial', 'run_failed'
  )),
  stage text check (stage is null or stage in (
    'scope-reviewer', 'evidence-reviewer', 'finding-reviewer', 'coordinator'
  )),
  status text check (status is null or status in (
    'in_progress', 'completed', 'failed', 'partial'
  )),
  summary text check (summary is null or char_length(summary) <= 500),
  created_at timestamptz not null default now(),
  constraint engagement_agent_run_events_workspace_engagement_fk
    foreign key (engagement_id, workspace_id)
    references public.engagements(id, workspace_id) on delete cascade
);

create index if not exists engagement_agent_run_events_run_created_idx
  on public.engagement_agent_run_events(run_id, created_at asc);
create index if not exists engagement_agent_run_events_workspace_created_idx
  on public.engagement_agent_run_events(workspace_id, engagement_id, created_at desc);

alter table public.engagement_agent_run_events enable row level security;

drop policy if exists "Workspace members can read agent run events" on public.engagement_agent_run_events;
create policy "Workspace members can read agent run events"
on public.engagement_agent_run_events for select to authenticated
using (public.is_workspace_member(workspace_id));

drop policy if exists "Workspace editors can append agent run events" on public.engagement_agent_run_events;
create policy "Workspace editors can append agent run events"
on public.engagement_agent_run_events for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member'])
  and exists (
    select 1
    from public.engagements e
    where e.id = public.engagement_agent_run_events.engagement_id
      and e.workspace_id = public.engagement_agent_run_events.workspace_id
  )
);

revoke all privileges on table public.engagement_agent_run_events from public, anon, authenticated;
grant select on table public.engagement_agent_run_events to authenticated;
grant insert (run_id, workspace_id, engagement_id, created_by, event_type, stage, status, summary)
  on public.engagement_agent_run_events to authenticated;
