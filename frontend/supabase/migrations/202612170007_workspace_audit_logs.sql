-- Workspace audit trail for engagement, inventory, and membership changes.
-- Apply after 202612170006_workspace_member_management.sql.
-- Audit entries store metadata only; assessment payloads and secrets are never copied.

create table if not exists public.workspace_audit_logs (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  actor_user_id uuid,
  action text not null check (action in ('insert', 'update', 'delete')),
  entity_type text not null check (entity_type in ('engagement', 'module_record', 'workspace_member')),
  entity_id text not null,
  summary text not null check (char_length(summary) <= 240),
  created_at timestamptz not null default now()
);

create index if not exists workspace_audit_logs_workspace_created_idx
  on public.workspace_audit_logs(workspace_id, created_at desc);

alter table public.workspace_audit_logs enable row level security;

drop policy if exists "Workspace admins can read audit logs" on public.workspace_audit_logs;
create policy "Workspace admins can read audit logs"
on public.workspace_audit_logs for select to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

revoke all privileges on table public.workspace_audit_logs from anon, authenticated;
grant select on table public.workspace_audit_logs to authenticated;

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
    return case when TG_OP = 'DELETE' then OLD else NEW end;
  end if;

  if TG_TABLE_NAME = 'engagements' then
    entity_key := 'engagement';
    record_key := coalesce(row_data ->> 'id', 'unknown');
    summary_text := initcap(action_key) || ' engagement: ' || coalesce(row_data ->> 'name', 'Untitled');
  elsif TG_TABLE_NAME = 'module_records' then
    entity_key := 'module_record';
    record_key := coalesce(row_data ->> 'id', 'unknown');
    summary_text := initcap(action_key) || ' ' || coalesce(row_data ->> 'module_key', 'module') || ' record: ' || coalesce(row_data ->> 'title', 'Untitled');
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

  if TG_OP = 'DELETE' then
    return OLD;
  end if;
  return NEW;
end;
$;

revoke all privileges on function public.log_workspace_record_change()
  from public, anon, authenticated;

drop trigger if exists audit_engagement_changes on public.engagements;
create trigger audit_engagement_changes
after insert or update or delete on public.engagements
for each row execute procedure public.log_workspace_record_change();

drop trigger if exists audit_module_record_changes on public.module_records;
create trigger audit_module_record_changes
after insert or update or delete on public.module_records
for each row execute procedure public.log_workspace_record_change();

drop trigger if exists audit_workspace_member_changes on public.workspace_members;
create trigger audit_workspace_member_changes
after insert or update or delete on public.workspace_members
for each row execute procedure public.log_workspace_record_change();
