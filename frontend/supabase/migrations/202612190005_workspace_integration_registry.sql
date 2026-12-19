-- Workspace integration registry. Provider credentials are deliberately not stored here.
-- A trusted OAuth callback/secret manager must own token exchange and connected-state updates.

create table if not exists public.workspace_integrations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  provider text not null
    check (provider in ('github', 'gitlab', 'bitbucket', 'slack', 'jira', 'linear', 'servicenow', 'mcp')),
  connection_label text not null check (char_length(btrim(connection_label)) between 1 and 120),
  external_account_label text not null default '' check (char_length(external_account_label) <= 180),
  connection_status text not null default 'pending'
    check (connection_status in ('pending', 'connected', 'error', 'disconnected')),
  scopes text[] not null default '{}'
    check (cardinality(scopes) <= 40),
  sync_enabled boolean not null default false,
  last_sync_at timestamptz,
  last_error text not null default '' check (char_length(last_error) <= 1000),
  safe_config jsonb not null default '{}'::jsonb
    check (jsonb_typeof(safe_config) = 'object' and pg_column_size(safe_config) <= 65536),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspace_integrations_workspace_label_unique
    unique (workspace_id, provider, connection_label),
  constraint workspace_integrations_id_workspace_unique unique (id, workspace_id)
);

create index if not exists workspace_integrations_workspace_updated_idx
  on public.workspace_integrations(workspace_id, updated_at desc);
create index if not exists workspace_integrations_provider_status_idx
  on public.workspace_integrations(workspace_id, provider, connection_status);

create table if not exists public.workspace_integration_events (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  integration_id uuid not null,
  actor_user_id uuid,
  event_type text not null check (event_type in ('created', 'updated', 'disconnected', 'deleted', 'sync_succeeded', 'sync_failed')),
  summary text not null check (char_length(summary) <= 240),
  created_at timestamptz not null default now()
);
-- Integration history survives deletion of the connection record.
create index if not exists workspace_integration_events_workspace_created_idx
  on public.workspace_integration_events(workspace_id, created_at desc);
create index if not exists workspace_integration_events_integration_created_idx
  on public.workspace_integration_events(integration_id, created_at desc);

create or replace function public.set_workspace_integration_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all privileges on function public.set_workspace_integration_updated_at()
  from public, anon, authenticated;

create trigger set_workspace_integrations_updated_at
before update on public.workspace_integrations
for each row execute procedure public.set_workspace_integration_updated_at();

create or replace function public.guard_workspace_integration_trusted_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if TG_OP = 'INSERT' and (new.connection_status <> 'pending' or new.last_sync_at is not null) then
      raise exception 'Only a trusted integration callback can mark a connection active or synchronized.'
        using errcode = '42501';
    end if;
    if TG_OP = 'UPDATE' and (
      new.connection_status = 'connected'
      or new.last_sync_at is distinct from old.last_sync_at
      or new.external_account_label is distinct from old.external_account_label
      or new.last_error is distinct from old.last_error
    ) then
      raise exception 'Only a trusted integration callback can update connection health and account identity.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all privileges on function public.guard_workspace_integration_trusted_fields()
  from public, anon, authenticated;

create trigger guard_workspace_integration_trusted_fields
before insert or update on public.workspace_integrations
for each row execute procedure public.guard_workspace_integration_trusted_fields();

create or replace function public.log_workspace_integration_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_data jsonb;
  old_data jsonb;
  event_key text;
  summary_text text;
begin
  if TG_OP = 'DELETE' then
    row_data := to_jsonb(OLD);
    event_key := 'deleted';
  elsif TG_OP = 'INSERT' then
    row_data := to_jsonb(NEW);
    event_key := 'created';
  else
    row_data := to_jsonb(NEW);
    old_data := to_jsonb(OLD);
    if old_data ->> 'connection_status' is distinct from row_data ->> 'connection_status'
      and row_data ->> 'connection_status' = 'disconnected' then
      event_key := 'disconnected';
    else
      event_key := 'updated';
    end if;
  end if;

  summary_text := initcap(event_key) || ' ' ||
    coalesce(row_data ->> 'provider', 'provider') || ' integration: ' ||
    coalesce(row_data ->> 'connection_label', 'connection');

  insert into public.workspace_integration_events (
    workspace_id, integration_id, actor_user_id, event_type, summary
  ) values (
    (row_data ->> 'workspace_id')::uuid,
    (row_data ->> 'id')::uuid,
    (select auth.uid()),
    event_key,
    left(summary_text, 240)
  );

  if TG_OP = 'DELETE' then return OLD; end if;
  return NEW;
end;
$$;

revoke all privileges on function public.log_workspace_integration_event()
  from public, anon, authenticated;

create trigger workspace_integration_event_log
after insert or update or delete on public.workspace_integrations
for each row execute procedure public.log_workspace_integration_event();

alter table public.workspace_integrations enable row level security;
alter table public.workspace_integration_events enable row level security;

create policy "Workspace admins can read integrations"
on public.workspace_integrations for select to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

create policy "Workspace admins can create integrations"
on public.workspace_integrations for insert to authenticated
with check (
  created_by = (select auth.uid())
  and updated_by = (select auth.uid())
  and public.has_workspace_role(workspace_id, array['owner', 'admin'])
);

create policy "Workspace admins can update integrations"
on public.workspace_integrations for update to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin']))
with check (
  updated_by = (select auth.uid())
  and public.has_workspace_role(workspace_id, array['owner', 'admin'])
);

create policy "Workspace owners can delete integrations"
on public.workspace_integrations for delete to authenticated
using (public.has_workspace_role(workspace_id, array['owner']));

create policy "Workspace admins can read integration events"
on public.workspace_integration_events for select to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

revoke all privileges on table public.workspace_integrations, public.workspace_integration_events
  from anon, authenticated;

grant select on table public.workspace_integrations, public.workspace_integration_events to authenticated;
grant insert (
  workspace_id, provider, connection_label, created_by, updated_by,
  safe_config
) on public.workspace_integrations to authenticated;
grant update (
  connection_label, scopes, sync_enabled, safe_config,
  connection_status, updated_by
) on public.workspace_integrations to authenticated;
grant delete on public.workspace_integrations to authenticated;
