-- Add workspace onboarding checklist progress to the module-records allowlist.
-- Apply after 202612170003_workspace_integrations.sql.

alter table public.module_records
  drop constraint if exists module_records_module_key_check;

alter table public.module_records
  add constraint module_records_module_key_check check (module_key in (
    'pr-reviews', 'integrations', 'repositories', 'domains', 'perimeter',
    'asset-discovery', 'supply-chain', 'containers', 'knowledge', 'support',
    'onboarding'
  ));
