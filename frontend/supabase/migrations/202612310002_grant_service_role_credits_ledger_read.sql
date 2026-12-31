-- The service-role key is used only by trusted server-side admin code.
-- RLS bypass does not override table-level privileges, so explicitly allow
-- the service role to read the ledger for the protected admin balance view.
grant select on table public.credits_ledger to service_role;
