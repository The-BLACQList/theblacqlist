# Ticket 341: Listing Pages Show Their Services

**Status:** Merged #489 `543c3185`, 9 Dec (founder: "merge 341"). Code only, no migration. Prod deploy Ready 08:55 ET. Follow-up: 342 makes a failed read like this one raise the alarm.

## Why

On 9 Dec the founder sent a screenshot of the prod Supabase Postgres logs: 711 errors in 24 hours. Almost all of them read `42703 column services.deleted_at does not exist`, a few every minute.

- **The cause:** `getEntityPageFromDB` (`lib/listings/entityPage.ts`) read a listing's services with `.is('deleted_at', null)`. The `services` table has never had a `deleted_at` column. It was created in `20260510000000_initial_blacqlist_mvp_schema.sql`, and its only later change is `group_label` (`20260622000003`). Services are hard-deleted (`lib/actions/dashboard/deleteService.ts`). The filter dates from the first commit (`142f6731`, 20 May).
- **Every page view failed:** each public listing page (`app/[citySlug]/[entityType]/[listingSlug]`) and each listing share card ran this read. Each run failed, logged the error and returned no rows.
- **Visitors never saw services:** pages rendered **no services**, even when the owner had added some. Owners still saw their services in the editor (`lib/listings/finishData.ts` has no filter). The rest of the page was unaffected, because every read is separate.
- **Why it grew on D0:** the error count rose with traffic once the site went public on 8 Dec.

## What Changes

| Where | Change |
|---|---|
| `lib/listings/entityPage.ts` | The services read drops `.is('deleted_at', null)`. A comment notes that services are hard-deleted. The other `deleted_at` filters in the file are on `listings`, which has the column, and stay. |
| `tests/listing-services-341.test.ts` (new) | No migration adds `deleted_at` to `services`. No `.from('services')` chain in `app/`, `lib/` or `components/` filters on it. The test failed on the old code (it found `lib/listings/entityPage.ts`). |
| `docs/blacqlist/tickets/340-…` + index | Status: Merged #488 `5bfcbc4f`. |

## Checks

- **Tests:** `npx tsc --noEmit` clean. `tests/listing-services-341.test.ts` passes 3/3; before the fix, 2 of those 3 failed.
- **Staging pages with services:** 5 published pages (for example `demo-test-business-123-storefront` with 11 and `onyx-frame-studio-demo` with 4).
- **After merge:** the prod Postgres logs should show no new `services.deleted_at` errors after the deploy time.

## Left As Is

- **Services shown on pages:** pages show whatever services their owners have saved. Nothing is hidden or reworded.
