-- Ticket 296, ask 5: a count-only read path for Operations.
--
-- Ops counts three tables from the founder's shell through the public REST API:
--   problem_reports          ?select=id&status=eq.new
--   stripe_events_processed  ?select=id&event_type=eq.invoice.payment_failed
--   failed_webhooks          ?select=id&resolved_at=is.null
-- with `Prefer: count=exact`. All three have RLS on and no read policy, so a
-- plain key counts 0, which reads as a false all-clear.
--
-- How it works:
-- - The call uses the public anon key plus a header `x-ops-read-key` carrying
--   Ops' own secret (BVOS_SUPABASE_OPS_READ_KEY). Never the service-role key.
-- - Only a SHA-256 hash of that secret is stored, in ops_read.keys, which the API
--   can't reach. Rows are added by hand per environment, never in a migration.
-- - anon may read only `id` and the one filter column of each table, and only
--   when the header matches. No report text, email, user id or payload.
-- - Without the header, or with a wrong one, anon still sees nothing.
--
-- Undo:
--   drop policy "ops read counts" on public.problem_reports;
--   drop policy "ops read counts" on public.stripe_events_processed;
--   drop policy "ops read counts" on public.failed_webhooks;
--   revoke select on public.problem_reports, public.stripe_events_processed,
--     public.failed_webhooks from anon;
--   grant select on public.problem_reports, public.stripe_events_processed,
--     public.failed_webhooks to anon;
--   drop schema ops_read cascade;

create schema if not exists ops_read;
revoke all on schema ops_read from public;

create table if not exists ops_read.keys (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  label text not null,
  created_at timestamptz not null default now()
);
revoke all on ops_read.keys from public, anon, authenticated;

-- True only when the request's x-ops-read-key header hashes to a stored key.
-- Outside a REST request there are no headers, so it is false.
create or replace function ops_read.allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from ops_read.keys k
    where k.key_hash = encode(
      extensions.digest(
        nullif(current_setting('request.headers', true)::json ->> 'x-ops-read-key', ''),
        'sha256'
      ),
      'hex'
    )
  )
$$;

revoke all on function ops_read.allowed() from public;
grant usage on schema ops_read to anon;
grant execute on function ops_read.allowed() to anon;

-- Column-level read for anon: id plus the filter column, nothing else.
revoke select on public.problem_reports from anon;
revoke select on public.stripe_events_processed from anon;
revoke select on public.failed_webhooks from anon;
grant select (id, status) on public.problem_reports to anon;
grant select (id, event_type) on public.stripe_events_processed to anon;
grant select (id, resolved_at) on public.failed_webhooks to anon;

drop policy if exists "ops read counts" on public.problem_reports;
create policy "ops read counts" on public.problem_reports
  for select to anon using ((select ops_read.allowed()));

drop policy if exists "ops read counts" on public.stripe_events_processed;
create policy "ops read counts" on public.stripe_events_processed
  for select to anon using ((select ops_read.allowed()));

drop policy if exists "ops read counts" on public.failed_webhooks;
create policy "ops read counts" on public.failed_webhooks
  for select to anon using ((select ops_read.allowed()));
