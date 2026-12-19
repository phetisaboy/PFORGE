-- Keep trusted-tool provenance reserved for a trusted server-side validation pipeline.

create or replace function public.guard_engagement_finding_provenance()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.source_type = 'tool_verified'
    and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Tool-verified provenance can only be assigned by a trusted server-side service.'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all privileges on function public.guard_engagement_finding_provenance()
  from public, anon, authenticated;

drop trigger if exists guard_engagement_finding_provenance on public.engagement_findings;
create trigger guard_engagement_finding_provenance
before insert or update of source_type on public.engagement_findings
for each row execute procedure public.guard_engagement_finding_provenance();
