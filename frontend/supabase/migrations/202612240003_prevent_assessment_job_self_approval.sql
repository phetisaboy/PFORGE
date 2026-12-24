-- Prevent a job submitter from approving their own request.
-- This mirrors the platform's separation between request and approval authority.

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
  where id = target_job_id
    and workspace_id = target_workspace_id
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

  update public.assessment_jobs
  set
    approval_status = approval_decision,
    approval_decided_by = actor_id,
    approval_decided_at = now(),
    status = case
      when approval_decision = 'approved' then 'queued'
      else 'cancelled'
    end
  where id = target_job_id
    and workspace_id = target_workspace_id
  returning * into updated_job;

  return next updated_job;
end;
$$;

revoke all privileges on function public.decide_assessment_job_approval(uuid, uuid, text)
  from public, anon;
grant execute on function public.decide_assessment_job_approval(uuid, uuid, text)
  to authenticated;
