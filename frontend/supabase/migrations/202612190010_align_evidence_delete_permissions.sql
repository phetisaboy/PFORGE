-- Align evidence-row and object deletion permissions.
-- A record creator may remove their own evidence; workspace owners/admins may
-- remove any evidence in the workspace. This also keeps failed-upload cleanup
-- available to the authenticated uploader without granting cross-user deletion.

drop policy if exists "Workspace admins can delete engagement evidence" on public.engagement_evidence;
create policy "Evidence creators and workspace admins can delete engagement evidence"
on public.engagement_evidence for delete to authenticated
using (
  created_by = (select auth.uid())
  or public.has_workspace_role(workspace_id, array['owner', 'admin'])
);

drop policy if exists "PFORGE workspace admins can delete evidence files" on storage.objects;
create policy "PFORGE evidence creators and workspace admins can delete evidence files"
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
