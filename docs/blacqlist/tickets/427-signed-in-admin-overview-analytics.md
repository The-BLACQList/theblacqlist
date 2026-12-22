# Ticket 427: Signed-In Refresh, Admin Overview and Analytics

**Phase:** V1.5 · **Priority:** P1 · **Status:** Built 2026-12-22, waits for the combined Preview walk with 430–432
**Depends on:** 426.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

The C Ops Calm overview, with metric labels that match their queries (S06).

## Scope

1. **Overview:** one dark card listing what is waiting. Gold numerals appear only inside it, and it turns white with "Nothing Is Waiting" when the counts are zero (Q6). Every count links to its queue (U11). Labels use the rail's nouns: "Category Requests" (U10). Keep the "Pending Entities" link with its count as the 2nd `<p>`, "Review Submissions" and "waiting for review" (e2e).
2. **Analytics:** labels from the metrics table: Members · All Time, Places Listed · All Time, Searches With No Match · 7 Days, Top Empty Searches, Most Viewed Pages, Top Cities by Listings. Drop Top Categories, which has no query. Check that Top Cities adds up to no more than Places Listed.

## Build Rules

From the plan's numbered rules: 8, 9, 22, 33, 38, 40.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-427-…` covers phone and desktop.

## As Built (2026-12-22)

- **Overview:** `components/admin/refresh/OverviewNew.tsx` and `WaitingCard.tsx`. One dark card lists what is waiting, each count a link to its queue. It turns white with "Nothing Is Waiting" at zero. Recent decisions say who decided and when (`lib/admin/recentDecisions.ts`).
- **Quick links:** the seven links became Make a Link and Email Preview. The rest repeat the rail.
- **Analytics:** `AnalyticsNew.tsx`. Labels say what they count. The charts have text axes and a hidden table of values. The nightly count and the Site Tour file sit in a disclosure.
- **Dropped from the new look:** Total Claims, Total Saves, Page Views this week, the Last Aggregation tile, average results on Top Searches, and each city's share.

### Bug Found and Fixed: Analytics Counted Too Little

Three counts ran under row security, so an admin only saw rows they could read as a member. The counts now use the service client, and lists page past Supabase's 1,000-row limit (`lib/admin/analyticsCounts.ts`).

**This changes today's look as well, with the flag off.** On staging, Registered Users went from 1 to 29, claims from 0 to 4 and saves from 2 to 14. The page shows the right numbers in production as soon as this merges.

### Tests

`tests/signed-in-admin-427.test.ts`, 14 tests.
