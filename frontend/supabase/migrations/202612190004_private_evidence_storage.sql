-- Private evidence file bucket with workspace and engagement path enforcement.
-- Expected object path: <workspace UUID>/<engagement UUID>/<opaque filename>.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'pforge-engagement-evidence',
  'pforge-engagement-evidence',
  false,
  10485760,
  array[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'text/plain',
    'text/csv',
    'application/json'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = 10485760,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_access_engagement_evidence_object(
  object_name text,
  allowed_roles text[]
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  path_parts text[];
  workspace_key uuid;
  engagement_key uuid;
begin
  path_parts := storage.foldername(object_name);
  if cardinality(path_parts) <> 2 then
    return false;
  end if;

  if path_parts[1] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    or path_parts[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    return false;
  end if;

  workspace_key := path_parts[1]::uuid;
  engagement_key := path_parts[2]::uuid;

  return exists (
    select 1
    from public.engagements e
    where e.id = engagement_key
      and e.workspace_id = workspace_key
      and public.has_workspace_role(e.workspace_id, allowed_roles)
  );
end;
$$;

revoke all privileges on function public.can_access_engagement_evidence_object(text, text[])
  from public, anon;
grant execute on function public.can_access_engagement_evidence_object(text, text[])
  to authenticated;

drop policy if exists "PFORGE workspace members can read evidence files" on storage.objects;
create policy "PFORGE workspace members can read evidence files"
on storage.objects for select to authenticated
using (
  bucket_id = 'pforge-engagement-evidence'
  and public.can_access_engagement_evidence_object(name, array['owner', 'admin', 'member', 'viewer'])
);

drop policy if exists "PFORGE workspace editors can upload evidence files" on storage.objects;
create policy "PFORGE workspace editors can upload evidence files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'pforge-engagement-evidence'
  and public.can_access_engagement_evidence_object(name, array['owner', 'admin', 'member'])
);

drop policy if exists "PFORGE workspace admins can delete evidence files" on storage.objects;
create policy "PFORGE workspace admins can delete evidence files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'pforge-engagement-evidence'
  and (
    public.can_access_engagement_evidence_object(name, array['owner', 'admin'])
    or (
      owner_id = (select auth.uid())::text
      and public.can_access_engagement_evidence_object(name, array['owner', 'admin', 'member'])
    )
  )
);
