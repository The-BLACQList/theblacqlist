# Ticket 373: Anonymous Visit Id on Page Visits

**Status:** Merged #578 `a5b2804a`. Migration applied staging then prod 2026-12-16; `purge-page-visits` checked in `cron.job` on both. Code, one migration (retention job only), Cookie Policy text.

## Why

This is D6 from the friction review of 2026-12-15 (`docs/blacqlist/product/friction-review.md`). The founder said yes on 2026-12-16, with a privacy review first.

- We can't see where signed-out visitors drop off. The listing `page_view` has no visit id.
- The health canary's "no sign-ups" rule counts visit ids on `page_view`, so it always counted 0 and could never fire.

Privacy review: `docs/blacqlist/compliance/visit-id-review.md`. Signed off by the founder 2026-12-16.

## What Changes

- **New event `page_visit`**, sent from the browser once per page opened (`components/analytics/VisitBeacon.tsx`, mounted in `app/layout.tsx`). It reuses the tab's existing random id (`blacq_sid`, sessionStorage), so nothing new is stored on the device.
- **Only a cleaned path is kept** (`lib/analytics/visitPath.ts`): no query or hash; account, dashboard, admin, auth and own-draft pages cut to their first part; anything that looks like an email or phone number dropped; 200 characters max.
- **The route keeps no account and no IP** for `page_visit`. It skips the user lookup, and drops any visit without a UUID id or a usable path.
- **Global Privacy Control:** no page visits are sent.
- **Kept 90 days:** `supabase/migrations/20261221000000_page_visit_retention.sql` adds `purge_page_visits()` and a nightly job at 03:35 UTC.
- **Canary** counts distinct visit ids on `page_visit` (`lib/health/canary.ts`).
- **Cookie Policy** gets a "Page Visits (Our Own Count)" entry naming `blacq_sid`; "Last updated" moves to December 16, 2026.

Not changed: `page_view` and every owner count (dashboard, nightly rollup, insights, activity ranking).

## Founder Steps

1. Sign off the privacy review (design + Cookie Policy text).
2. ~~After merge: apply the migration to staging, then prod; confirm `purge-page-visits` in `cron.job`.~~ Done 2026-12-16 (SQL file, same MD5 on both; not in the migration ledger, like the earlier drifted ones).

## Check

- `tests/visit-id-373.test.ts`: path cleaning, id check, the route keeps no account, other events unchanged.
- Full unit suite, typecheck and lint pass.
