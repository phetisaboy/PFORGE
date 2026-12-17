-- Allow an authenticated user to create a workspace and become its owner.
-- Membership creation stays inside one SECURITY DEFINER transaction.
-- Apply after migrations 001-004 in the dedicated PFORGE Supabase project.

create or replace function public.create_workspace(workspace_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  clean_name text := btrim(coalesce(workspace_name, ''));
  new_workspace_id uuid;
begin
  if actor_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if char_length(clean_name) < 1 or char_length(clean_name) > 100 then
    raise exception 'Workspace name must be between 1 and 100 characters'
      using errcode = '22023';
  end if;

  insert into public.workspaces (name, created_by)
  values (clean_name, actor_id)
  returning id into new_workspace_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (new_workspace_id, actor_id, 'owner');

  return new_workspace_id;
end;
$$;

revoke all privileges on function public.create_workspace(text)
  from public, anon, authenticated;
grant execute on function public.create_workspace(text) to authenticated;
