-- Guard task state even when rows are inserted directly through the authenticated Supabase client.
-- Updates to state columns are otherwise reserved for transition_engagement_task().

create or replace function public.guard_engagement_task_state()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allowed_next text[];
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;

  if TG_OP = 'INSERT' then
    if (new.status = 'queued' and new.approval_status = 'not_required')
      or (new.status = 'awaiting_approval' and new.approval_status = 'pending') then
      return new;
    end if;
    raise exception 'Planning tasks must start queued or awaiting approval.'
      using errcode = '22023';
  end if;

  if new.status is not distinct from old.status
    and new.approval_status is not distinct from old.approval_status then
    return new;
  end if;

  if old.status = 'awaiting_approval' and old.approval_status = 'pending'
    and new.approval_status in ('approved', 'rejected') then
    if not public.has_workspace_role(old.workspace_id, array['owner', 'admin']) then
      raise exception 'Only workspace owners and admins can decide task approvals.'
        using errcode = '42501';
    end if;
    if (new.approval_status = 'approved' and new.status = 'planning')
      or (new.approval_status = 'rejected' and new.status = 'paused') then
      return new;
    end if;
    raise exception 'Invalid task approval transition.' using errcode = '22023';
  end if;

  allowed_next := case old.status
    when 'queued' then array['planning', 'paused', 'cancelled']
    when 'planning' then array['awaiting_approval', 'paused', 'completed', 'failed', 'cancelled']
    when 'awaiting_approval' then array['paused', 'cancelled']
    when 'paused' then array['planning', 'cancelled']
    when 'failed' then array['planning', 'cancelled']
    else array[]::text[]
  end;

  if new.status = 'planning' and old.approval_status in ('pending', 'rejected') then
    raise exception 'A pending or rejected task approval must be resolved before planning resumes.' using errcode = '22023';
  end if;

  if new.status = any(allowed_next)
    and new.approval_status = case when new.status = 'awaiting_approval' then 'pending' else old.approval_status end then
    return new;
  end if;

  raise exception 'Invalid planning task state transition.'
    using errcode = '22023';
end;
$$;

revoke all privileges on function public.guard_engagement_task_state()
  from public, anon, authenticated;

drop trigger if exists guard_engagement_task_state on public.engagement_tasks;
create trigger guard_engagement_task_state
before insert or update of status, approval_status on public.engagement_tasks
for each row execute procedure public.guard_engagement_task_state();
