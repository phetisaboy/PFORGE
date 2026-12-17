-- Add a stable legacy identifier so browser-only module records can be
-- imported safely and retried without creating duplicates.

alter table public.module_records
  add column if not exists legacy_local_id text;

alter table public.module_records
  add constraint module_records_legacy_local_id_length_check
  check (legacy_local_id is null or char_length(legacy_local_id) between 1 and 120);

alter table public.module_records
  add constraint module_records_workspace_module_legacy_local_id_key
  unique (workspace_id, module_key, legacy_local_id);
