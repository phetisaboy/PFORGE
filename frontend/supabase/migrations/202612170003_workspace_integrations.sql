-- Allow integration setup notes to use the workspace-scoped record API.
-- Store notes and documentation references only; never store OAuth tokens or secrets.

alter table public.module_records
  drop constraint if exists module_records_module_key_check;

alter table public.module_records
  add constraint module_records_module_key_check check (module_key in (
    'pr-reviews', 'integrations', 'repositories', 'domains', 'perimeter',
    'asset-discovery', 'supply-chain', 'containers', 'knowledge', 'support'
  ));
