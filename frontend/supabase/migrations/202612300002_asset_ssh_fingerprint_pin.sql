-- Store the observed SSH host-key fingerprint separately from control proof.
-- This field is a continuity pin only; it never verifies initial ownership.
alter table public.assets
  add column if not exists ssh_host_key_fingerprint text;

alter table public.assets
  drop constraint if exists assets_ssh_fingerprint_format;

alter table public.assets
  add constraint assets_ssh_fingerprint_format check (
    ssh_host_key_fingerprint is null
    or ssh_host_key_fingerprint ~ '^SHA256:[A-Za-z0-9+/]{43}$'
  );

alter table public.assets
  drop constraint if exists assets_ssh_fingerprint_type;

alter table public.assets
  add constraint assets_ssh_fingerprint_type check (
    ssh_host_key_fingerprint is null or asset_type = 'network_host'
  );
