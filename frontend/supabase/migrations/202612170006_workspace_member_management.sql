-- Workspace member roster, scoped profile visibility, and audited role changes.
-- Apply after 202612170005_module_record_legacy_import.sql.

create or replace function public.shares_workspace_with(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members mine
    join public.workspace_members theirs
      on theirs.workspace_id = mine.workspace_id
    where mine.user_id = (select auth.uid())
      and theirs.user_id = target_user_id
  );
$$;

revoke all privileges on function public.shares_workspace_with(uuid)
  from public, anon, authenticated;
grant execute on function public.shares_workspace_with(uuid) to authenticated;

drop policy if exists "Workspace members can read shared member profiles" on public.profiles;
create policy "Workspace members can read shared member profiles"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or public.shares_workspace_with(id));

create table if not exists public.workspace_member_audit (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  target_user_id uuid not null references auth.users(id) on delete restrict,
  previous_role text not null check (previous_role in ('owner', 'admin', 'member', 'viewer')),
  new_role text not null check (new_role in ('owner', 'admin', 'member', 'viewer')),
  created_at timestamptz not null default now()
);

create index if not exists workspace_member_audit_workspace_created_idx
  on public.workspace_member_audit(workspace_id, created_at desc);

alter table public.workspace_member_audit enable row level security;

drop policy if exists "Workspace admins can read member role audit" on public.workspace_member_audit;
create policy "Workspace admins can read member role audit"
on public.workspace_member_audit for select to authenticated
using (public.has_workspace_role(workspace_id, array['owner', 'admin']));

revoke all privileges on table public.workspace_member_audit from anon, authenticated;
grant select on table public.workspace_member_audit to authenticated;

create or replace function public.change_workspace_member_role(
  target_workspace_id uuid,
  target_user_id uuid,
  new_role text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  actor_role text;
  previous_role text;
begin
  if actor_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if new_role not in ('admin', 'member', 'viewer') then
    raise exception 'Invalid workspace role' using errcode = '22023';
  end if;

  select wm.role into actor_role
  from public.workspace_members wm
  where wm.workspace_id = target_workspace_id
    and wm.user_id = actor_id;

  if actor_role is null or actor_role not in ('owner', 'admin') then
    raise exception 'Workspace owner or admin role required' using errcode = '42501';
  end if;

  select wm.role into previous_role
  from public.workspace_members wm
  where wm.workspace_id = target_workspace_id
    and wm.user_id = target_user_id
  for update;

  if previous_role is null then
    raise exception 'Workspace member not found' using errcode = 'P0002';
  end if;

  if previous_role = 'owner' then
    raise exception 'The workspace owner role cannot be changed here' using errcode = '42501';
  end if;

  if actor_id = target_user_id and previous_role <> new_role then
    raise exception 'You cannot change your own workspace role' using errcode = '42501';
  end if;

  if actor_role = 'admin' and (previous_role = 'admin' or new_role = 'admin') then
    raise exception 'Only the workspace owner can manage administrator roles' using errcode = '42501';
  end if;

  if previous_role = new_role then
    return;
  end if;

  update public.workspace_members
  set role = new_role
  where workspace_id = target_workspace_id
    and user_id = target_user_id;

  insert into public.workspace_member_audit (
    workspace_id, actor_user_id, target_user_id, previous_role, new_role
  ) values (
    target_workspace_id, actor_id, target_user_id, previous_role, new_role
  );
end;
$$;

revoke all privileges on function public.change_workspace_member_role(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.change_workspace_member_role(uuid, uuid, text)
  to authenticated;
