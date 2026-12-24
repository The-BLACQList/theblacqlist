-- =============================================================================
-- Ticket 492: when a verification request was decided.
-- =============================================================================
-- Ownership documents are deleted 12 months after we decide. An approved
-- request has `verified_at`, but a declined one recorded no date, and
-- `verified_at` is cleared when a badge is taken away. This keeps the date of
-- the last decision either way.
--
--   verification_reviewed_at   set on approve, on decline, and when a waiting
--                              request is ended by taking the badge away.
--                              Null: never decided.
--
-- Nothing is backfilled: on 2026-12-24 no page had a document, on staging or
-- on production. No new policy or grant. Additive and nullable, so the app
-- before this change keeps working.
--
-- GATE-DATA: staging first, then production (founder approved 2026-12-24).
-- Production needs it BEFORE the code: the decision writes this column.
-- Idempotent: safe to run twice.
--
-- DOWN (only after the code that writes it is gone):
--   ALTER TABLE public.listings DROP COLUMN IF EXISTS verification_reviewed_at;
-- =============================================================================

alter table public.listings
  add column if not exists verification_reviewed_at timestamptz;

comment on column public.listings.verification_reviewed_at is 'When the last verification request was decided (ticket 492). Its documents are deleted 12 months later.';
