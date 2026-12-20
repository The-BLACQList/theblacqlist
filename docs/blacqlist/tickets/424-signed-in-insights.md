# Ticket 424: Signed-In Refresh, Insights

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 418.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

Insights was left out of the 11-21 restyle. The founder put it back in with one summary card (F1, DR-003).

## Scope

1. **Busiest-day card:** "{Day}s Have the Most Page Views". Over the last 30 days, {Day}s averaged X page views and other days averaged Y. End with plain timing advice: "Post a new photo or a Happening Now update on {day before} so it is up for {Day}." Counts and periods only, never people, reach or causes (DR-008). Source: `entity_analytics_daily.page_views` by weekday.
2. **Tiles** are labelled as in the metrics table: Page Views, Taps on Your Page (with "N from your storefront"), New Saves, Shares. "12% More", not a longer sentence (U20).
3. **New Saves** counts only `save_toggled` events that add a save (v3 note c).
4. **All Time:** Saves (`listings.save_count`, "how many saves the page has now") and Reviews (`listings.review_count`).
5. **Storefront:** Item Views, Item Clicks and Top Items, shown only while the Shop is open and the page has items. Note that clicks before 2026-11-21 were never recorded.
6. **Hide Total Views.** `listings.view_count` is never written. Log the bug.
7. **Chart:** follows rule 22, with the values table inside a hidden div and naming the weekday.
8. Keep "Last 30 Days", "Last 7 Days" and the h1 "Insights" (e2e). Free owners still see no page views (round 3 decision).

## Build Rules

From the plan's numbered rules: 9, 21, 22, 38, 40.

## Done When

- A unit test covers the weekday average and the save count, which must never count unsaves.
- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-424-…` covers phone and desktop.
