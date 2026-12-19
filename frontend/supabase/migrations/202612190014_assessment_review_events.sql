-- Append-only metadata events for source review and SARIF preview requests.
-- Source text, SARIF payloads, findings, secrets, and target details are never copied here.

create table if not exists public.assessment_review_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  event_type text not null check (event_type in ('source_review', 'sarif_import')),
  input_count integer not null default 0 check (input_count between 0 and 25),
  result_count integer not null default 0 check (result_count between 0 and 1000),
  engine_version text not null check (char_length(engine_version) <= 40),
  created_at timestamptz not null default now()
);

create index if not exists assessment_review_events_workspace_created_idx
  on public.assessment_review_events(workspace_id, created_at desc);

alter table public.assessment_review_events enable row level security;

drop policy if exists "Workspace admins can read assessment review events" on public.assessment_review_events;
create policy "Workspace admins can read assessment review events"
on public.assessment_review_events for select to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

drop policy if exists "Workspace editors can append assessment review events" on public.assessment_review_events;
create policy "Workspace editors can append assessment review events"
on public.assessment_review_events for insert to authenticated
with check (
  actor_user_id = (select auth.uid())
  and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member'])
);

-- Clients can read administrative history and append their own metadata events.
-- No UPDATE or DELETE privileges are granted, keeping this event stream append-only.
revoke all privileges on table public.assessment_review_events from public, anon, authenticated;
grant select on table public.assessment_review_events to authenticated;
grant insert (workspace_id, actor_user_id, event_type, input_count, result_count, engine_version)
  on public.assessment_review_events to authenticated;
