-- Narrow service-to-Supabase result callback.
-- Only the service_role may invoke the function; direct table access remains revoked.

create table if not exists public.assessment_job_service_requests (
  key_id text not null check (char_length(key_id) between 1 and 64),
  request_id text not null check (char_length(request_id) between 16 and 128),
  created_at timestamptz not null default now(),
  primary key (key_id, request_id)
);

alter table public.assessment_job_service_requests enable row level security;
revoke all privileges on table public.assessment_job_service_requests
  from public, anon, authenticated, service_role;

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

  return updated_job;
exception
  when unique_violation then
    raise exception 'Service callback request has already been consumed.'
      using errcode = '22023';
end;
$$;

revoke all privileges on function public.record_assessment_job_result(
  uuid, uuid, text, text, text, jsonb, text
) from public, anon, authenticated;
grant execute on function public.record_assessment_job_result(
  uuid, uuid, text, text, text, jsonb, text
) to service_role;
