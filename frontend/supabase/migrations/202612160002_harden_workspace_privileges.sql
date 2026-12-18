-- Restrict direct client privileges for the initial workspace schema.
-- RLS policies remain the row-level boundary; these grants are the table/column boundary.
-- Apply after 202612160001_initial_workspace.sql in the dedicated PFORGE Supabase project.

revoke all privileges on table
  public.profiles,
  public.workspaces,
  public.workspace_members
from anon, authenticated;

grant select on table public.profiles to authenticated;
grant update (display_name) on table public.profiles to authenticated;

grant select on table public.workspaces to authenticated;
grant update (name) on table public.workspaces to authenticated;

grant select on table public.workspace_members to authenticated;

-- Membership changes remain server-managed; normal clients cannot insert,
-- update, or delete membership rows.
revoke all privileges on function public.is_workspace_member(uuid)
  from public, anon, authenticated;
grant execute on function public.is_workspace_member(uuid) to authenticated;

revoke all privileges on function public.has_workspace_role(uuid, text[])
  from public, anon, authenticated;
grant execute on function public.has_workspace_role(uuid, text[]) to authenticated;

-- The auth trigger runs under Supabase's auth administration role. It creates
-- the profile, personal workspace, and owner membership using its definer rights.
revoke all privileges on function public.handle_new_user()
  from public, anon, authenticated;
grant execute on function public.handle_new_user() to supabase_auth_admin;
