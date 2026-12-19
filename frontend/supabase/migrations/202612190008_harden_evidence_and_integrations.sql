-- Follow-up hardening for evidence ownership and integration registry edits.
-- Keep storage deletion aligned with evidence-row deletion (workspace owners/admins).
-- Permit ordinary label/scope edits on connected/error integrations while preserving
-- trusted-provider ownership of connection health and account identity fields.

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
      (
        new.connection_status is distinct from old.connection_status
        and new.connection_status not in ('pending', 'disconnected')
      )
      or (new.sync_enabled and new.connection_status <> 'connected')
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

drop policy if exists "PFORGE workspace admins can delete evidence files" on storage.objects;
create policy "PFORGE workspace admins can delete evidence files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'pforge-engagement-evidence'
  and public.can_access_engagement_evidence_object(name, array['owner', 'admin'])
);
