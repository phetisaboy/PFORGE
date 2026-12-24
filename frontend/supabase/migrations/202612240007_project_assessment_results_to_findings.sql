-- Project successful offline job findings into the engagement record system.
-- All generated findings remain ai_assisted / needs_review. This function never
-- marks supplied or heuristic output as tool_verified.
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
  source_job public.assessment_jobs;
  item jsonb;
  item_title text;
  item_description text;
  item_severity text;
  item_category text;
  item_confidence numeric;
  item_metadata jsonb;
  item_index integer := 0;
  created_finding_id uuid;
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

  select * into source_job
  from public.assessment_jobs
  where id = target_job_id
    and workspace_id = target_workspace_id
    and approval_status = 'approved'
    and status in ('queued', 'running')
  for update;

  if not found then
    raise exception 'Approved assessment job not found or already finalized.'
      using errcode = 'P0002';
  end if;

  insert into public.assessment_job_service_requests(key_id, request_id)
    values (service_key_id, service_request_id);

  update public.assessment_jobs
     set status = terminal_status,
         result_metadata = supplied_result_metadata,
         error_code = supplied_error_code
   where id = target_job_id
     and workspace_id = target_workspace_id
   returning * into updated_job;

  if terminal_status = 'succeeded'
     and jsonb_typeof(supplied_result_metadata -> 'findings') = 'array' then
    for item in
      select value
      from jsonb_array_elements(supplied_result_metadata -> 'findings') with ordinality as entries(value, ordinal)
      where ordinal <= 200
    loop
      item_index := item_index + 1;
      if jsonb_typeof(item) <> 'object' then
        continue;
      end if;

      item_title := left(coalesce(nullif(btrim(item ->> 'rule_id'), ''), 'PFORGE analysis finding'), 180);
      item_description := left(coalesce(item ->> 'message', 'Imported analysis result requires review.'), 12000);
      item_severity := case lower(coalesce(item ->> 'severity', ''))
        when 'critical' then 'critical'
        when 'high' then 'high'
        when 'medium' then 'medium'
        when 'low' then 'low'
        when 'informational' then 'informational'
        else 'informational'
      end;
      item_category := left(coalesce(
        supplied_result_metadata ->> 'engine_id',
        supplied_result_metadata ->> 'engine',
        source_job.job_type
      ), 120);
      item_confidence := null;
      if coalesce(item ->> 'confidence', '') ~ '^[0-9]+(\.[0-9]+)?$' then
        if (item ->> 'confidence')::numeric between 0 and 1 then
          item_confidence := (item ->> 'confidence')::numeric;
        end if;
      end if;
      item_metadata := jsonb_build_object(
        'origin', 'pforge_assessment_job',
        'job_id', target_job_id,
        'result_index', item_index,
        'analysis_provenance', coalesce(item ->> 'provenance', 'pforge_job_result'),
        'validated', false,
        'source_finding', item
      );
      if pg_column_size(item_metadata) > 65536 then
        item_metadata := jsonb_build_object(
          'origin', 'pforge_assessment_job',
          'job_id', target_job_id,
          'result_index', item_index,
          'validated', false,
          'source_finding_truncated', true
        );
      end if;

      insert into public.engagement_findings (
        workspace_id, engagement_id, created_by, title, description,
        severity, status, confidence, category, affected_asset,
        source_type, remediation, metadata
      ) values (
        source_job.workspace_id, source_job.engagement_id, source_job.created_by,
        item_title, item_description, item_severity, 'needs_review',
        item_confidence, item_category, '',
        'ai_assisted', left(coalesce(item ->> 'remediation', ''), 12000),
        item_metadata
      ) returning id into created_finding_id;

      insert into public.engagement_evidence (
        workspace_id, engagement_id, finding_id, created_by, evidence_type,
        title, description, source_label, metadata
      ) values (
        source_job.workspace_id, source_job.engagement_id, created_finding_id,
        source_job.created_by, 'note',
        'PFORGE analysis evidence',
        left(item_description, 12000),
        'PFORGE approved assessment job',
        jsonb_build_object(
          'origin', 'pforge_assessment_job',
          'job_id', target_job_id,
          'result_index', item_index,
          'validated', false,
          'analysis_provenance', coalesce(item ->> 'provenance', 'pforge_job_result')
        )
      );
    end loop;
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
