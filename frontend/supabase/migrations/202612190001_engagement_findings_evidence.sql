-- Normalized engagement findings and evidence metadata.
-- Apply after 202612170007_workspace_audit_logs.sql.
-- File bytes are not stored in these tables. Use private object storage with
-- separately reviewed upload/download policies before enabling file uploads.

create unique index if not exists engagements_id_workspace_unique
  on public.engagements(id, workspace_id);

create table if not exists public.engagement_findings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  engagement_id uuid not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 180),
  description text not null default '' check (char_length(description) <= 12000),
  severity text not null default 'informational'
    check (severity in ('informational', 'low', 'medium', 'high', 'critical')),
  status text not null default 'draft'
    check (status in ('draft', 'needs_review', 'confirmed', 'accepted_risk', 'false_positive', 'resolved', 'reopened')),
  confidence numeric(4,3)
    check (confidence is null or confidence between 0 and 1),
  category text not null default '' check (char_length(category) <= 120),
  affected_asset text not null default '' check (char_length(affected_asset) <= 500),
  source_type text not null default 'user_supplied'
    check (source_type in ('user_supplied', 'ai_assisted', 'imported', 'tool_verified')),
  remediation text not null default '' check (char_length(remediation) <= 12000),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object' and pg_column_size(metadata) <= 65536),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint engagement_findings_engagement_workspace_fk
    foreign key (engagement_id, workspace_id)
    references public.engagements(id, workspace_id) on delete cascade,
  constraint engagement_findings_id_workspace_unique unique (id, workspace_id)
);

create index if not exists engagement_findings_workspace_updated_idx
  on public.engagement_findings(workspace_id, updated_at desc);
create index if not exists engagement_findings_engagement_idx
  on public.engagement_findings(engagement_id, created_at desc);
create index if not exists engagement_findings_status_severity_idx
  on public.engagement_findings(workspace_id, status, severity);

create table if not exists public.engagement_evidence (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  engagement_id uuid not null,
  finding_id uuid,
  created_by uuid not null references auth.users(id) on delete restrict,
  evidence_type text not null default 'note'
    check (evidence_type in ('note', 'url', 'file_reference', 'screenshot', 'log', 'request_response', 'other')),
  title text not null check (char_length(btrim(title)) between 1 and 180),
  description text not null default '' check (char_length(description) <= 12000),
  source_label text not null default '' check (char_length(source_label) <= 240),
  source_url text not null default '' check (char_length(source_url) <= 2048),
  storage_path text not null default '' check (char_length(storage_path) <= 1024),
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-fA-F]{64}$'),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object' and pg_column_size(metadata) <= 65536),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint engagement_evidence_engagement_workspace_fk
    foreign key (engagement_id, workspace_id)
    references public.engagements(id, workspace_id) on delete cascade,
  constraint engagement_evidence_finding_workspace_fk
    foreign key (finding_id, workspace_id)
    references public.engagement_findings(id, workspace_id) on delete set null (finding_id)
);

create index if not exists engagement_evidence_workspace_created_idx
  on public.engagement_evidence(workspace_id, created_at desc);
create index if not exists engagement_evidence_engagement_idx
  on public.engagement_evidence(engagement_id, created_at desc);
create index if not exists engagement_evidence_finding_idx
  on public.engagement_evidence(finding_id) where finding_id is not null;

create or replace function public.set_engagement_child_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all privileges on function public.set_engagement_child_updated_at()
  from public, anon, authenticated;

create trigger set_engagement_findings_updated_at
before update on public.engagement_findings
for each row execute procedure public.set_engagement_child_updated_at();

create trigger set_engagement_evidence_updated_at
before update on public.engagement_evidence
for each row execute procedure public.set_engagement_child_updated_at();

alter table public.engagement_findings enable row level security;
alter table public.engagement_evidence enable row level security;

create policy "Workspace members can read engagement findings"
on public.engagement_findings for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy "Editors can create engagement findings"
on public.engagement_findings for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member'])
);

create policy "Editors can update engagement findings"
on public.engagement_findings for update to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']))
with check (public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']));

create policy "Workspace admins can delete engagement findings"
on public.engagement_findings for delete to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

create policy "Workspace members can read engagement evidence"
on public.engagement_evidence for select to authenticated
using (public.is_workspace_member(workspace_id));

create policy "Editors can create engagement evidence"
on public.engagement_evidence for insert to authenticated
with check (
  created_by = (select auth.uid())
  and public.has_workspace_role(workspace_id, array['owner', 'admin', 'member'])
);

create policy "Editors can update engagement evidence"
on public.engagement_evidence for update to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']))
with check (public.has_workspace_role(workspace_id, array['owner', 'admin', 'member']));

create policy "Workspace admins can delete engagement evidence"
on public.engagement_evidence for delete to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

revoke all privileges on table public.engagement_findings, public.engagement_evidence
  from anon, authenticated;

grant select on table public.engagement_findings, public.engagement_evidence
  to authenticated;

grant insert (
  workspace_id, engagement_id, created_by, title, description, severity,
  status, confidence, category, affected_asset, source_type, remediation, metadata
) on public.engagement_findings to authenticated;

grant update (
  title, description, severity, status, confidence, category,
  affected_asset, source_type, remediation, metadata
) on public.engagement_findings to authenticated;

grant delete on public.engagement_findings to authenticated;

grant insert (
  workspace_id, engagement_id, finding_id, created_by, evidence_type, title,
  description, source_label, source_url, storage_path, sha256, metadata
) on public.engagement_evidence to authenticated;

grant update (
  finding_id, evidence_type, title, description, source_label,
  source_url, storage_path, sha256, metadata
) on public.engagement_evidence to authenticated;

grant delete on public.engagement_evidence to authenticated;

-- Extend the existing metadata-only audit trail for normalized records.
alter table public.workspace_audit_logs
  drop constraint if exists workspace_audit_logs_entity_type_check;

alter table public.workspace_audit_logs
  add constraint workspace_audit_logs_entity_type_check
  check (entity_type in (
    'engagement', 'module_record', 'workspace_member',
    'engagement_finding', 'engagement_evidence'
  ));

create or replace function public.log_workspace_record_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_data jsonb;
  workspace_key uuid;
  record_key text;
  actor_key uuid := (select auth.uid());
  entity_key text;
  summary_text text;
  action_key text := lower(TG_OP);
begin
  if TG_OP = 'DELETE' then
    row_data := to_jsonb(OLD);
  else
    row_data := to_jsonb(NEW);
  end if;

  workspace_key := nullif(row_data ->> 'workspace_id', '')::uuid;

  if workspace_key is null then
    if TG_OP = 'DELETE' then return OLD; end if;
    return NEW;
  end if;

  record_key := coalesce(row_data ->> 'id', row_data ->> 'user_id', 'unknown');

  if TG_TABLE_NAME = 'engagements' then
    entity_key := 'engagement';
    summary_text := initcap(action_key) || ' engagement: ' || coalesce(row_data ->> 'name', 'Untitled');
  elsif TG_TABLE_NAME = 'module_records' then
    entity_key := 'module_record';
    summary_text := initcap(action_key) || ' ' || coalesce(row_data ->> 'module_key', 'module') || ' record: ' || coalesce(row_data ->> 'title', 'Untitled');
  elsif TG_TABLE_NAME = 'engagement_findings' then
    entity_key := 'engagement_finding';
    summary_text := initcap(action_key) || ' finding: ' || coalesce(row_data ->> 'title', 'Untitled');
  elsif TG_TABLE_NAME = 'engagement_evidence' then
    entity_key := 'engagement_evidence';
    summary_text := initcap(action_key) || ' evidence: ' || coalesce(row_data ->> 'title', 'Untitled');
  else
    entity_key := 'workspace_member';
    record_key := coalesce(row_data ->> 'user_id', 'unknown');
    summary_text := initcap(action_key) || ' workspace member role: ' || coalesce(row_data ->> 'role', 'unknown');
  end if;

  insert into public.workspace_audit_logs (
    workspace_id, actor_user_id, action, entity_type, entity_id, summary
  ) values (
    workspace_key, actor_key, action_key, entity_key, record_key, left(summary_text, 240)
  );

  if TG_OP = 'DELETE' then return OLD; end if;
  return NEW;
end;
$$;

revoke all privileges on function public.log_workspace_record_change()
  from public, anon, authenticated;

create trigger audit_engagement_finding_changes
after insert or update or delete on public.engagement_findings
for each row execute procedure public.log_workspace_record_change();

create trigger audit_engagement_evidence_changes
after insert or update or delete on public.engagement_evidence
for each row execute procedure public.log_workspace_record_change();
