-- Enforce task state transitions and approval authority inside PostgreSQL.
-- API checks are for friendly errors; this function is the authoritative boundary.

revoke update (status, approval_status) on public.engagement_tasks from authenticated;

create or replace function public.transition_engagement_task(
  target_task_id uuid,
  target_workspace_id uuid,
  next_status text default null,
  next_approval_status text default null
)
returns setof public.engagement_tasks
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_task public.engagement_tasks%rowtype;
  resulting_task public.engagement_tasks%rowtype;
  actor_id uuid := (select auth.uid());
  allowed_next text[];
  resolved_status text;
  resolved_approval text;
begin
  if actor_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select * into current_task
  from public.engagement_tasks
  where id = target_task_id and workspace_id = target_workspace_id
  for update;

  if not found then
    raise exception 'Planning task not found.' using errcode = 'P0002';
  end if;

  if not public.has_workspace_role(target_workspace_id, array['owner', 'admin', 'member']) then
    raise exception 'Workspace editor role required.' using errcode = '42501';
  end if;

  resolved_status := current_task.status;
  resolved_approval := current_task.approval_status;

  if next_approval_status is not null then
    if next_status is not null then
      raise exception 'Approval and status changes must be submitted separately.' using errcode = '22023';
    end if;

    if not public.has_workspace_role(target_workspace_id, array['owner', 'admin']) then
      raise exception 'Only workspace owners and admins can decide task approvals.' using errcode = '42501';
    end if;

    if current_task.status <> 'awaiting_approval' or current_task.approval_status <> 'pending' then
      raise exception 'Task is not awaiting an approval decision.' using errcode = '22023';
    end if;

    if next_approval_status = 'approved' then
      resolved_approval := 'approved';
      resolved_status := 'planning';
    elsif next_approval_status = 'rejected' then
      resolved_approval := 'rejected';
      resolved_status := 'paused';
    else
      raise exception 'Approval decision must be approved or rejected.' using errcode = '22023';
    end if;
  elsif next_status is not null then
    allowed_next := case current_task.status
      when 'queued' then array['planning', 'paused', 'cancelled']
      when 'planning' then array['awaiting_approval', 'paused', 'completed', 'failed', 'cancelled']
      when 'awaiting_approval' then array['paused', 'cancelled']
      when 'paused' then array['planning', 'cancelled']
      when 'failed' then array['planning', 'cancelled']
      else array[]::text[]
    end;

    if not next_status = any(allowed_next) then
      raise exception 'Invalid task state transition.' using errcode = '22023';
    end if;

    if next_status = 'planning' and current_task.approval_status in ('pending', 'rejected') then
      raise exception 'A pending or rejected task approval must be resolved before planning resumes.' using errcode = '22023';
    end if;

    resolved_status := next_status;
    if next_status = 'awaiting_approval' then
      resolved_approval := 'pending';
    end if;
  else
    raise exception 'A task status or approval decision is required.' using errcode = '22023';
  end if;

  update public.engagement_tasks
  set status = resolved_status, approval_status = resolved_approval
  where id = target_task_id and workspace_id = target_workspace_id
  returning * into resulting_task;

  return next resulting_task;
end;
$$;

revoke all privileges on function public.transition_engagement_task(uuid, uuid, text, text)
  from public, anon;
grant execute on function public.transition_engagement_task(uuid, uuid, text, text)
  to authenticated;
