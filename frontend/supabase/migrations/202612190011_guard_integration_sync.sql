-- Keep automatic synchronization disabled until a trusted service enables it.
-- Authenticated clients may disconnect or edit descriptive labels/scopes, but
-- cannot directly toggle sync on or manufacture a connected/sync-ready state.

create or replace function public.guard_workspace_integration_trusted_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if TG_OP = 'INSERT' and (
      new.connection_status <> 'pending'
      or new.last_sync_at is not null
      or new.sync_enabled
    ) then
      raise exception 'Only a trusted integration callback can establish a connection or enable synchronization.'
        using errcode = '42501';
    end if;

    if TG_OP = 'UPDATE' and (
      (
        new.connection_status is distinct from old.connection_status
        and new.connection_status not in ('pending', 'disconnected')
      )
      or (new.sync_enabled and not old.sync_enabled)
      or (new.sync_enabled and new.connection_status <> 'connected')
      or new.last_sync_at is distinct from old.last_sync_at
      or new.external_account_label is distinct from old.external_account_label
      or new.last_error is distinct from old.last_error
    ) then
      raise exception 'Only a trusted integration callback can update connection health, account identity or enable synchronization.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;
