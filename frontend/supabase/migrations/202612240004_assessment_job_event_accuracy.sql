-- Tighten assessment job history semantics.
-- Updates to unrelated timestamps/metadata must not masquerade as result events,
-- and the submitted request identity must remain immutable after creation.

create or replace function public.guard_assessment_job_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if OLD.workspace_id is distinct from NEW.workspace_id
     or OLD.engagement_id is distinct from NEW.engagement_id
     or OLD.created_by is distinct from NEW.created_by
     or OLD.job_type is distinct from NEW.job_type
     or OLD.idempotency_key is distinct from NEW.idempotency_key
     or OLD.input_metadata is distinct from NEW.input_metadata
     or OLD.created_at is distinct from NEW.created_at then
    raise exception 'Submitted assessment job identity and input are immutable.'
      using errcode = '22023';
  end if;

  return NEW;
end;
$$;

revoke all privileges on function public.guard_assessment_job_update()
  from public, anon, authenticated;

drop trigger if exists guard_assessment_job_update on public.assessment_jobs;
create trigger guard_assessment_job_update
before update on public.assessment_jobs
for each row execute procedure public.guard_assessment_job_update();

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
    elsif OLD.result_metadata is distinct from NEW.result_metadata
       or OLD.error_code is distinct from NEW.error_code then
      event_key := 'result_recorded';
      summary_text := 'Assessment job result record updated.';
    else
      -- updated_at or other non-event fields changed; do not create misleading history.
      return NEW;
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
