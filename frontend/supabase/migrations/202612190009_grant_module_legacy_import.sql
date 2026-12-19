-- Allow the authenticated legacy-import endpoint to write its stable deduplication key.
-- The original module_records table uses column-level INSERT grants, so adding the
-- column alone does not grant permission to include it in an INSERT statement.

grant insert (legacy_local_id)
  on public.module_records to authenticated;
