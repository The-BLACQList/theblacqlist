# Ticket 427: Signed-In Refresh, Admin Overview and Analytics

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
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
