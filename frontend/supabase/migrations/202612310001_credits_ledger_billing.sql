-- PFORGE workspace credits ledger and approval-time billing.
-- Balances are derived from immutable ledger movements; no balance is stored.

create table if not exists public.credits_ledger (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete restrict,
  job_id uuid,
  kind text not null check (kind in ('signup_grant', 'debit', 'refund', 'admin_grant')),
  credits integer not null check (credits > 0),
  note text check (note is null or char_length(note) <= 240),
  actor_user_id uuid,
  created_at timestamptz not null default now(),
  constraint credits_ledger_job_workspace_fk
    foreign key (job_id, workspace_id)
    references public.assessment_jobs(id, workspace_id) on delete restrict,
  constraint credits_ledger_job_kind_consistency check (
    (kind in ('debit', 'refund') and job_id is not null)
    or (kind in ('signup_grant', 'admin_grant') and job_id is null)
  )
);

create unique index if not exists credits_ledger_one_debit_per_job
  on public.credits_ledger(job_id) where kind = 'debit';
create unique index if not exists credits_ledger_one_refund_per_job
  on public.credits_ledger(job_id) where kind = 'refund';
create unique index if not exists credits_ledger_one_signup_grant_per_workspace
  on public.credits_ledger(workspace_id) where kind = 'signup_grant';
create index if not exists credits_ledger_workspace_created_idx
  on public.credits_ledger(workspace_id, created_at desc, id desc);

alter table public.credits_ledger enable row level security;
revoke all privileges on table public.credits_ledger from public, anon, authenticated, service_role;
grant select on table public.credits_ledger to authenticated;
create policy "Workspace members can read credit ledger"
on public.credits_ledger for select to authenticated
using (public.is_workspace_member(workspace_id));

create or replace function public.prevent_credits_ledger_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'The credits ledger is append-only.'
    using errcode = '42501';
end;
$$;

revoke all privileges on function public.prevent_credits_ledger_mutation()
  from public, anon, authenticated, service_role;
create trigger credits_ledger_append_only
before update or delete on public.credits_ledger
for each row execute procedure public.prevent_credits_ledger_mutation();

create or replace function public.assessment_job_credit_cost(job_type text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case job_type
    when 'report_generation' then 0
    when 'document_review' then 1
    when 'sarif_import' then 1
    when 'domain_review' then 3
    else null
  end;
$$;
revoke all privileges on function public.assessment_job_credit_cost(text)
  from public, anon, authenticated, service_role;

create or replace function public.get_workspace_credit_balance(target_workspace_id uuid)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  balance bigint;
begin
  if (select auth.uid()) is null
     or not public.is_workspace_member(target_workspace_id) then
    raise exception 'Workspace access denied.' using errcode = '42501';
  end if;

  select coalesce(sum(case
    when kind in ('signup_grant', 'refund', 'admin_grant') then credits
    when kind = 'debit' then -credits
    else 0
  end), 0)
  into balance
  from public.credits_ledger
  where workspace_id = target_workspace_id;

  return balance;
end;
$$;
revoke all privileges on function public.get_workspace_credit_balance(uuid)
  from public, anon;
grant execute on function public.get_workspace_credit_balance(uuid) to authenticated;

-- Award the initial grant only after Supabase marks the user's email verified.
create or replace function public.grant_signup_credits_for_user(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from auth.users
    where id = target_user_id and email_confirmed_at is not null
  ) then
    return;
  end if;

  insert into public.credits_ledger (
    workspace_id, kind, credits, note, actor_user_id
  )
  select w.id, 'signup_grant', 5, 'Verified-email signup grant', target_user_id
  from public.workspaces w
  where w.created_by = target_user_id
  on conflict do nothing;
end;
$$;
revoke all privileges on function public.grant_signup_credits_for_user(uuid)
  from public, anon, authenticated, service_role;

create or replace function public.handle_verified_user_signup_credits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email_confirmed_at is not null then
    perform public.grant_signup_credits_for_user(new.id);
  end if;
  return new;
end;
$$;
revoke all privileges on function public.handle_verified_user_signup_credits()
  from public, anon, authenticated, service_role;

drop trigger if exists grant_verified_signup_credits on auth.users;
create trigger grant_verified_signup_credits
after insert or update of email_confirmed_at on auth.users
for each row execute procedure public.handle_verified_user_signup_credits();

create or replace function public.handle_new_verified_workspace_credits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.grant_signup_credits_for_user(new.created_by);
  return new;
end;
$$;
revoke all privileges on function public.handle_new_verified_workspace_credits()
  from public, anon, authenticated, service_role;

drop trigger if exists grant_verified_workspace_signup_credits on public.workspaces;
create trigger grant_verified_workspace_signup_credits
after insert on public.workspaces
for each row execute procedure public.handle_new_verified_workspace_credits();

-- Backfill verified users' existing workspaces. The unique index makes this safe to rerun.
insert into public.credits_ledger (
  workspace_id, kind, credits, note, actor_user_id
)
select w.id, 'signup_grant', 5, 'Verified-email signup grant', w.created_by
from public.workspaces w
join auth.users u on u.id = w.created_by
where u.email_confirmed_at is not null
on conflict do nothing;

-- Keep all job charging inside the approval transaction. Lock the workspace
-- row so simultaneous approvals cannot spend the same available credits.
create or replace function public.decide_assessment_job_approval(
  target_job_id uuid,
  target_workspace_id uuid,
  approval_decision text
)
returns setof public.assessment_jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  current_job public.assessment_jobs%rowtype;
  updated_job public.assessment_jobs%rowtype;
  job_cost integer;
  available_credits bigint;
begin
  if actor_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if approval_decision is null or approval_decision not in ('approved', 'rejected') then
    raise exception 'Approval decision must be approved or rejected.'
      using errcode = '22023';
  end if;

  if not public.has_workspace_role(target_workspace_id, array['owner', 'admin']) then
    raise exception 'Only workspace owners and admins can decide assessment job approvals.'
      using errcode = '42501';
  end if;

  select * into current_job
  from public.assessment_jobs
  where id = target_job_id and workspace_id = target_workspace_id
  for update;

  if not found then
    raise exception 'Assessment job not found.' using errcode = 'P0002';
  end if;

  if current_job.created_by = actor_id then
    raise exception 'A job submitter cannot approve or reject their own request.'
      using errcode = '42501';
  end if;

  if current_job.status <> 'awaiting_approval'
     or current_job.approval_status <> 'pending' then
    raise exception 'Assessment job is not awaiting an approval decision.'
      using errcode = '22023';
  end if;

  if approval_decision = 'approved' then
    perform 1 from public.workspaces
    where id = target_workspace_id
    for update;

    job_cost := public.assessment_job_credit_cost(current_job.job_type);
    if job_cost is null then
      raise exception 'No credit cost is configured for this job type.'
        using errcode = '22023';
    end if;

    select coalesce(sum(case
      when kind in ('signup_grant', 'refund', 'admin_grant') then credits
      when kind = 'debit' then -credits
      else 0
    end), 0)
    into available_credits
    from public.credits_ledger
    where workspace_id = target_workspace_id;

    if available_credits < job_cost then
      raise exception 'Insufficient workspace credits. Required: %, available: %.',
        job_cost, available_credits using errcode = 'P0001';
    end if;

    if job_cost > 0 then
      insert into public.credits_ledger (
        workspace_id, job_id, kind, credits, note, actor_user_id
      ) values (
        target_workspace_id, current_job.id, 'debit', job_cost,
        'Approved ' || current_job.job_type || ' job', actor_id
      );
    end if;
  end if;

  update public.assessment_jobs
  set approval_status = approval_decision,
      approval_decided_by = actor_id,
      approval_decided_at = now(),
      status = case when approval_decision = 'approved' then 'queued' else 'cancelled' end
  where id = target_job_id and workspace_id = target_workspace_id
  returning * into updated_job;

  return next updated_job;
end;
$$;

revoke all privileges on function public.decide_assessment_job_approval(uuid, uuid, text)
  from public, anon;
grant execute on function public.decide_assessment_job_approval(uuid, uuid, text)
  to authenticated;

-- Failed jobs receive exactly one refund for the amount actually debited.
create or replace function public.record_assessment_job_result(
  target_job_id uuid,
  target_workspace_id uuid,
  service_key_id text,
  service_request_id text,
  terminal_status text,
  supplied_result_metadata jsonb,
  supplied_error_code text
)
returns public.assessment_jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_job public.assessment_jobs;
  debited_credits integer;
begin
  if (select auth.role()) is distinct from 'service_role' then
    raise exception 'Service role required for assessment job result callback.'
      using errcode = '42501';
  end if;

  if service_key_id is null or service_key_id !~ '^[A-Za-z0-9._-]{1,64}$'
     or service_request_id is null or service_request_id !~ '^[A-Za-z0-9._:-]{16,128}$' then
    raise exception 'Invalid service callback identity.' using errcode = '22023';
  end if;

  if terminal_status is null or terminal_status not in ('succeeded', 'failed')
     or supplied_result_metadata is null
     or jsonb_typeof(supplied_result_metadata) is distinct from 'object'
     or pg_column_size(supplied_result_metadata) > 65536
     or (supplied_error_code is not null and char_length(supplied_error_code) > 80)
     or (terminal_status = 'succeeded' and supplied_error_code is not null)
     or (terminal_status = 'failed' and supplied_error_code is null) then
    raise exception 'Invalid assessment job result payload.' using errcode = '22023';
  end if;

  insert into public.assessment_job_service_requests(key_id, request_id)
    values (service_key_id, service_request_id);

  update public.assessment_jobs
     set status = terminal_status,
         result_metadata = supplied_result_metadata,
         error_code = supplied_error_code
   where id = target_job_id
     and workspace_id = target_workspace_id
     and approval_status = 'approved'
     and status in ('queued', 'running')
   returning * into updated_job;

  if not found then
    raise exception 'Approved assessment job not found or no longer awaiting a result.'
      using errcode = 'P0002';
  end if;

  if terminal_status = 'failed' then
    select credits into debited_credits
    from public.credits_ledger
    where job_id = updated_job.id and workspace_id = target_workspace_id
      and kind = 'debit';

    if debited_credits is not null then
      insert into public.credits_ledger (
        workspace_id, job_id, kind, credits, note
      ) values (
        target_workspace_id, updated_job.id, 'refund', debited_credits,
        'Automatic refund for failed ' || updated_job.job_type || ' job'
      );
    end if;
  end if;

  return updated_job;
exception
  when unique_violation then
    raise exception 'Service callback request or credit movement has already been consumed.'
      using errcode = '22023';
end;
$$;

revoke all privileges on function public.record_assessment_job_result(
  uuid, uuid, text, text, text, jsonb, text
) from public, anon, authenticated;
grant execute on function public.record_assessment_job_result(
  uuid, uuid, text, text, text, jsonb, text
) to service_role;

-- Manual grants are deliberately callable only with the service-role JWT.
create or replace function public.admin_grant_credits(
  target_workspace_id uuid,
  credits integer,
  note text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_id bigint;
begin
  if (select auth.role()) is distinct from 'service_role' then
    raise exception 'Service role required.' using errcode = '42501';
  end if;

  if target_workspace_id is null or credits is null or credits < 1 or credits > 100000
     or note is null or char_length(btrim(note)) < 1 or char_length(note) > 240 then
    raise exception 'A workspace, 1-100000 credits, and a note of 1-240 characters are required.'
      using errcode = '22023';
  end if;

  insert into public.credits_ledger (
    workspace_id, kind, credits, note
  ) values (
    target_workspace_id, 'admin_grant', credits, btrim(note)
  )
  returning id into inserted_id;

  return inserted_id;
end;
$$;
revoke all privileges on function public.admin_grant_credits(uuid, integer, text)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_grant_credits(uuid, integer, text)
  to service_role;
