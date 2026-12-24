-- PFORGE assessment job records and append-only event history.
-- Foundation only: jobs can be submitted for approval but cannot execute tools,
-- contact targets, or transition into a running state in this migration.

create table if not exists public.assessment_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  engagement_id uuid not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  job_type text not null
    check (job_type in ('document_review', 'sarif_import', 'report_generation')),
  status text not null default 'awaiting_approval'
    check (status in ('awaiting_approval', 'queued', 'running', 'succeeded', 'failed', 'cancelled')),
  approval_status text not null default 'pending'
    check (approval_status in ('pending', 'approved', 'rejected')),
  approval_decided_by uuid references auth.users(id) on delete restrict,
  approval_decided_at timestamptz,
  idempotency_key text
    check (idempotency_key is null or char_length(idempotency_key) between 8 and 128),
  input_metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(input_metadata) = 'object' and pg_column_size(input_metadata) <= 65536),
  result_metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(result_metadata) = 'object' and pg_column_size(result_metadata) <= 65536),
  error_code text check (error_code is null or char_length(error_code) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assessment_jobs_engagement_workspace_fk
    foreign key (engagement_id, workspace_id)
    references public.engagements(id, workspace_id) on delete cascade,
  constraint assessment_jobs_id_workspace_unique unique (id, workspace_id),
  constraint assessment_jobs_approval_consistency check (
    (approval_status = 'pending' and approval_decided_by is null and approval_decided_at is null)
    or
    (approval_status in ('approved', 'rejected') and approval_decided_by is not null and approval_decided_at is not null)
  ),
  constraint assessment_jobs_state_consistency check (
    (status = 'awaiting_approval' and approval_status = 'pending')
    or
    (status in ('queued', 'running', 'succeeded', 'failed') and approval_status = 'approved')
    or
    (status = 'cancelled')
  )
);

create unique index if not exists assessment_jobs_idempotency_idx
  on public.assessment_jobs(workspace_id, idempotency_key)
  where idempotency_key is not null;

create index if not exists assessment_jobs_workspace_created_idx
  on public.assessment_jobs(workspace_id, created_at desc);

create index if not exists assessment_jobs_engagement_status_idx
  on public.assessment_jobs(engagement_id, status, created_at desc);

create table if not exists public.assessment_job_events (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  job_id uuid not null,
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null
    check (event_type in ('submitted', 'approval_decided', 'status_changed', 'result_recorded')),
  previous_status text,
  new_status text,
  summary text not null check (char_length(summary) <= 240),
  event_metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(event_metadata) = 'object' and pg_column_size(event_metadata) <= 16384),
  created_at timestamptz not null default now(),
  constraint assessment_job_events_job_workspace_fk
    foreign key (job_id, workspace_id)
    references public.assessment_jobs(id, workspace_id) on delete cascade
);

create index if not exists assessment_job_events_workspace_created_idx
  on public.assessment_job_events(workspace_id, created_at desc);
create index if not exists assessment_job_events_job_created_idx
  on public.assessment_job_events(job_id, created_at desc);

create or replace function public.set_assessment_job_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all privileges on function public.set_assessment_job_updated_at()
  from public, anon, authenticated;

create trigger set_assessment_jobs_updated_at
before update on public.assessment_jobs
for each row execute procedure public.set_assessment_job_updated_at();

create or replace function public.log_assessment_job_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_key text;
  summary_text text;
  previous_state text;
begin
  if TG_OP = 'INSERT' then
    event_key := 'submitted';
    summary_text := 'Assessment job submitted for approval: ' || NEW.job_type;
  else
    previous_state := OLD.status;
    if OLD.approval_status is distinct from NEW.approval_status then
      event_key := 'approval_decided';
      summary_text := 'Assessment job approval decision: ' || NEW.approval_status;
    elsif OLD.status is distinct from NEW.status then
      event_key := 'status_changed';
      summary_text := 'Assessment job status changed: ' || NEW.status;
    else
      event_key := 'result_recorded';
      summary_text := 'Assessment job record updated.';
    end if;
  end if;

  insert into public.assessment_job_events (
    workspace_id, job_id, actor_user_id, event_type,
    previous_status, new_status, summary
  ) values (
    NEW.workspace_id, NEW.id, (select auth.uid()), event_key,
    previous_state, NEW.status, left(summary_text, 240)
  );

  return NEW;
end;
$$;

revoke all privileges on function public.log_assessment_job_event()
  from public, anon, authenticated;

create trigger assessment_job_event_log
after insert or update on public.assessment_jobs
for each row execute procedure public.log_assessment_job_event();

alter table public.assessment_jobs enable row level security;
alter table public.assessment_job_events enable row level security;

create policy "Workspace members can read assessment jobs"
on public.assessment_jobs for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy "Workspace editors can submit assessment jobs"
on public.assessment_jobs for insert to authenticated
with check (
  created_by = (select auth.uid())
  and status = 'awaiting_approval'
  and approval_status = 'pending'
  and approval_decided_by is null
  and approval_decided_at is null
  and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member'])
);

create policy "Workspace members can read assessment job events"
on public.assessment_job_events for select to authenticated
using (public.is_workspace_member(workspace_id));

revoke all privileges on table public.assessment_jobs, public.assessment_job_events
  from anon, authenticated;

grant select on table public.assessment_jobs, public.assessment_job_events to authenticated;
grant insert (
  workspace_id, engagement_id, created_by, job_type, idempotency_key, input_metadata
) on public.assessment_jobs to authenticated;

-- No client update/delete privileges on jobs and no client insert/update/delete
-- privileges on events. Approval and worker transitions require later,
-- separately-reviewed server-side functions.
