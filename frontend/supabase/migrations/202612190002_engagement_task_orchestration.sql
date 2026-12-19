-- Planning-only agent task orchestration foundation.
-- This migration does not execute tools, access targets, or launch agents.

create table if not exists public.engagement_tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  engagement_id uuid not null,
  parent_task_id uuid,
  created_by uuid not null references auth.users(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 180),
  description text not null default '' check (char_length(description) <= 12000),
  task_type text not null default 'planning'
    check (task_type in ('scope_review', 'planning', 'evidence_review', 'reporting')),
  status text not null default 'queued'
    check (status in ('queued', 'planning', 'awaiting_approval', 'paused', 'completed', 'failed', 'cancelled')),
  approval_status text not null default 'not_required'
    check (approval_status in ('not_required', 'pending', 'approved', 'rejected')),
  execution_mode text not null default 'planning_only'
    check (execution_mode = 'planning_only'),
  assigned_agent text not null default 'coordinator'
    check (assigned_agent in ('coordinator', 'scope_reviewer', 'planner', 'evidence_reviewer', 'report_writer')),
  result_summary text not null default '' check (char_length(result_summary) <= 12000),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object' and pg_column_size(metadata) <= 65536),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint engagement_tasks_engagement_workspace_fk
    foreign key (engagement_id, workspace_id)
    references public.engagements(id, workspace_id) on delete cascade,
  constraint engagement_tasks_id_workspace_unique unique (id, workspace_id),
  constraint engagement_tasks_parent_workspace_fk
    foreign key (parent_task_id, workspace_id)
    references public.engagement_tasks(id, workspace_id) on delete set null (parent_task_id)
);

create index if not exists engagement_tasks_workspace_updated_idx
  on public.engagement_tasks(workspace_id, updated_at desc);
create index if not exists engagement_tasks_engagement_status_idx
  on public.engagement_tasks(engagement_id, status, created_at desc);
create index if not exists engagement_tasks_parent_idx
  on public.engagement_tasks(parent_task_id) where parent_task_id is not null;

create table if not exists public.engagement_task_events (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id uuid not null,
  actor_user_id uuid,
  event_type text not null
    check (event_type in ('created', 'status_changed', 'approval_changed', 'updated', 'deleted')),
  previous_status text,
  new_status text,
  summary text not null check (char_length(summary) <= 240),
  created_at timestamptz not null default now(),
  constraint engagement_task_events_task_workspace_fk
    foreign key (task_id, workspace_id)
    references public.engagement_tasks(id, workspace_id) on delete cascade
);

create index if not exists engagement_task_events_workspace_created_idx
  on public.engagement_task_events(workspace_id, created_at desc);
create index if not exists engagement_task_events_task_created_idx
  on public.engagement_task_events(task_id, created_at desc);

create or replace function public.set_engagement_task_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all privileges on function public.set_engagement_task_updated_at()
  from public, anon, authenticated;

create trigger set_engagement_tasks_updated_at
before update on public.engagement_tasks
for each row execute procedure public.set_engagement_task_updated_at();

create or replace function public.log_engagement_task_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_data jsonb;
  old_data jsonb;
  event_key text;
  summary_text text;
begin
  if TG_OP = 'DELETE' then
    row_data := to_jsonb(OLD);
    old_data := row_data;
    event_key := 'deleted';
    summary_text := 'Deleted planning task: ' || coalesce(row_data ->> 'title', 'Untitled');
  elsif TG_OP = 'INSERT' then
    row_data := to_jsonb(NEW);
    event_key := 'created';
    summary_text := 'Created planning task: ' || coalesce(row_data ->> 'title', 'Untitled');
  else
    row_data := to_jsonb(NEW);
    old_data := to_jsonb(OLD);
    if old_data ->> 'status' is distinct from row_data ->> 'status' then
      event_key := 'status_changed';
      summary_text := 'Task status changed: ' || coalesce(row_data ->> 'title', 'Untitled');
    elsif old_data ->> 'approval_status' is distinct from row_data ->> 'approval_status' then
      event_key := 'approval_changed';
      summary_text := 'Task approval changed: ' || coalesce(row_data ->> 'title', 'Untitled');
    else
      event_key := 'updated';
      summary_text := 'Updated planning task: ' || coalesce(row_data ->> 'title', 'Untitled');
    end if;
  end if;

  insert into public.engagement_task_events (
    workspace_id, task_id, actor_user_id, event_type,
    previous_status, new_status, summary
  ) values (
    (row_data ->> 'workspace_id')::uuid,
    (row_data ->> 'id')::uuid,
    (select auth.uid()),
    event_key,
    old_data ->> 'status',
    row_data ->> 'status',
    left(summary_text, 240)
  );

  if TG_OP = 'DELETE' then return OLD; end if;
  return NEW;
end;
$$;

revoke all privileges on function public.log_engagement_task_event()
  from public, anon, authenticated;

create trigger engagement_task_event_log
after insert or update or delete on public.engagement_tasks
for each row execute procedure public.log_engagement_task_event();

alter table public.engagement_tasks enable row level security;
alter table public.engagement_task_events enable row level security;

create policy "Workspace members can read engagement tasks"
on public.engagement_tasks for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy "Editors can create engagement tasks"
on public.engagement_tasks for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member'])
);

create policy "Editors can update engagement tasks"
on public.engagement_tasks for update to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']))
with check (public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']));

create policy "Workspace admins can delete engagement tasks"
on public.engagement_tasks for delete to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

create policy "Workspace members can read engagement task events"
on public.engagement_task_events for select to authenticated
using (public.is_workspace_member(workspace_id));

revoke all privileges on table public.engagement_tasks, public.engagement_task_events
  from anon, authenticated;

grant select on table public.engagement_tasks, public.engagement_task_events to authenticated;
grant insert (
  workspace_id, engagement_id, parent_task_id, created_by, title, description,
  task_type, status, approval_status, assigned_agent, result_summary, metadata
) on public.engagement_tasks to authenticated;
grant update (
  parent_task_id, title, description, task_type, status, approval_status,
  assigned_agent, result_summary, metadata
) on public.engagement_tasks to authenticated;
grant delete on public.engagement_tasks to authenticated;
grant usage, select on sequence public.engagement_task_events_id_seq to authenticated;
