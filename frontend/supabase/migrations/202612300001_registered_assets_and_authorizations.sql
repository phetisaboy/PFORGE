-- PFORGE registered assets and server-verified authorization records.
-- Client roles are read-only. All mutations use the server-side service role.
create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  asset_type text not null check (
    asset_type in ('domain', 'network_host', 'repository', 'cloud_account', 'lab')
  ),
  identifier text not null check (char_length(identifier) between 1 and 2048),
  allowed_ports integer[] not null default '{}',
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint assets_id_workspace_unique unique (id, workspace_id),
  constraint assets_workspace_type_identifier_unique unique (workspace_id, asset_type, identifier),
  constraint assets_allowed_ports_valid check (
    array_position(allowed_ports, null) is null
    and 1 <= all (allowed_ports)
    and 65535 >= all (allowed_ports)
  ),
  constraint assets_ports_network_host_only check (
    asset_type = 'network_host' or cardinality(allowed_ports) = 0
  )
);

create index if not exists assets_workspace_created_idx
  on public.assets(workspace_id, created_at desc);

create table if not exists public.asset_authorizations (
  id uuid primary key default gen_random_uuid(),
  asset_id uuid not null,
  workspace_id uuid not null,
  method text not null check (
    method in ('dns_txt', 'http_token', 'ssh_host_key', 'cloud_role', 'github_identity', 'signed_letter')
  ),
  token_hash text,
  verified_at timestamptz,
  verified_by uuid references auth.users(id) on delete restrict,
  authorized_by_letter boolean not null default false,
  second_approver_id uuid references auth.users(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint asset_authorizations_asset_workspace_fk
    foreign key (asset_id, workspace_id)
    references public.assets(id, workspace_id) on delete cascade,
  constraint asset_authorizations_verification_class check (
    (
      method = 'signed_letter'
      and authorized_by_letter = true
      and verified_at is null
      and verified_by is null
      and second_approver_id is not null
      and second_approver_id <> created_by
    )
    or
    (
      method <> 'signed_letter'
      and authorized_by_letter = false
      and second_approver_id is null
      and (verified_at is null or verified_by is not null)
    )
  ),
  constraint asset_authorizations_token_hash_format check (
    token_hash is null or token_hash ~ '^[0-9a-f]{64}$'
  ),
  constraint asset_authorizations_expiry_after_creation check (expires_at > created_at)
);

create unique index if not exists asset_authorizations_one_active_per_asset
  on public.asset_authorizations(asset_id)
  where revoked_at is null;

create index if not exists asset_authorizations_workspace_asset_idx
  on public.asset_authorizations(workspace_id, asset_id, expires_at desc);

alter table public.assets enable row level security;
alter table public.asset_authorizations enable row level security;

drop policy if exists "Workspace members can read assets" on public.assets;
create policy "Workspace members can read assets"
on public.assets for select to authenticated
using (public.is_workspace_member(workspace_id));

drop policy if exists "Workspace members can read asset authorizations" on public.asset_authorizations;
create policy "Workspace members can read asset authorizations"
on public.asset_authorizations for select to authenticated
using (public.is_workspace_member(workspace_id));

revoke all privileges on table public.assets, public.asset_authorizations
  from anon, authenticated;
grant select on table public.assets, public.asset_authorizations to authenticated;

-- Mutations are server-only. Do not add authenticated INSERT/UPDATE/DELETE grants or policies.
revoke all privileges on table public.assets, public.asset_authorizations from public;
grant select, insert, update, delete on table public.assets, public.asset_authorizations to service_role;
