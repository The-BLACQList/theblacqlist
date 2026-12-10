# Ticket 342: Failed Page Reads Raise the Alarm

**Status:** Merged #490 `2976311d` (9 Dec). Code only, no migration. Pages look the same; failures now show up in the Vercel logs, in Sentry, and in the Watchtower's "Site checks failing".

## Why

Ticket 341: the services read on every listing page failed for months (Postgres 42703), and nothing alerted. On 9 Dec the founder asked why the early warning didn't catch it.

- **The page hid failed reads.** `getEntityPageFromDB` (`lib/listings/entityPage.ts`) loads about 30 parts, each with its own read. supabase-js answers a failed read with `{ data: null, error }` and doesn't throw. Every part ignored `error` and showed nothing. No log line, no Sentry event.
  - Most of the "fail-soft" comments date from when a table might not be migrated yet. Every table now exists, so a failure today is a real fault.
- **The flow check couldn't see a part fail.** The `listing` check in `lib/health/flowChecks.ts` (ticket 296) passed as long as the loader returned the listing, which it still did.
- **The Watchtower has no database error feed.** That is Ops' half: the "Database errors" feed (ADR-091), which reads the Supabase Postgres logs.

## What Changes

| Where | Change |
|---|---|
| `lib/observability/readErrors.ts` (new) | `soft(part, query)` awaits a read and hands the result back unchanged, so each part's own fallback still applies. When the read failed it calls `noteReadError`: an error line `[read-failed] <part> <code>` in the Vercel logs, a Sentry message with fingerprint `['read-failed', part, code]` (one issue per part, so the new-issue alert emails once), at most once per 10 minutes per instance for each part and code. Only the part name and the Postgres/PostgREST code are sent: never the upstream message (it can quote a filter value), never row data. `collectReadErrors(fn)` returns the parts that failed while `fn` ran. |
| `lib/listings/entityPage.ts` | Every read in `getEntityPageFromDB` goes through `soft('<part>', …)`: the listing itself, services, photos, reviews, related cards, attributes, videos, links, FAQs, buttons, posts, deals, order links, stores, team, credentials, documents, highlights, holiday hours, albums, AI-made tags, booking, review names/ratings/photos, event and job details, organizer and hiring pages, featured award. A failed locations read is reported in its `catch`. What the page shows is unchanged. |
| `lib/health/flowChecks.ts` | The `listing` check runs the loader inside `collectReadErrors`. If any part failed it fails with `page parts failed: <parts>` (part names only, which keeps the "short, fixed reason" rule). The early-warning cron then counts it, and the Watchtower's "Site checks failing" goes up. |
| `tests/read-errors-342.test.ts` (new) | The helper logs, captures and collects; no upstream text is sent; Sentry hears once per window; a good read is quiet. A source guard: every `.from(`/`.rpc(` in `getEntityPageFromDB` sits inside `soft(` (it failed when one read was unwrapped). |
| `tests/early-warning-296.test.ts` | The listing check fails with `page parts failed: services` when a part reports a failure. |
| `tests/related-listings.test.ts` | Its source check now looks for the two related passes inside `soft(`. |
| `docs/blacqlist/tickets/341-…` + index | Status: Merged #489 `543c3185`. |

## Checks

- `npx tsc --noEmit` clean. ESLint clean on the changed files. Vitest: 342, 296 and 341 suites pass.
- **Preview:** listing pages answer 200 and show their services; `/api/health/flows` passes; the Preview's Vercel logs show no `[read-failed]` lines. Any that show up are real hidden faults, and go to the founder before merge.
- **After merge:** prod `/api/health/flows` 5/5, and no `[read-failed]` in the Vercel logs in the first hour (or a report of what shows).

## Left As Is

- **Other pages:** only the listing page loader is wrapped: it is what the flow check exercises and what failed in 341. Search, the map, the Collective and dashboards keep their reads as they are. Ops' Database errors feed covers every page from the Postgres side.
- **Shared helpers:** `attachLevels` (`lib/listings/levelRows.ts`) and the Shop (`lib/marketplace/profileShop.ts`) keep their own fail-soft handling.
