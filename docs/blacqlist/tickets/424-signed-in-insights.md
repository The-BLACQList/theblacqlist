# Ticket 424: Signed-In Refresh, Insights

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #677 `a4b2d759` 2026-12-22 (flag off in prod)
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

## As Built (2026-12-22)

All of it is behind `FEATURE_SIGNED_IN_REFRESH`. With the flag off, the page renders exactly as on main. `page.tsx` branches on the flag before its old return. `PeriodToggle` gains a `fresh` prop. `ExplainNumbers` and `StatTile` only gain `look-new:` classes or optional fields.

- **Numbers:** `lib/analytics/insightsLook.ts`, pure and unit tested.
  - `padDaily` fills the days the nightly rollup left out with zeros.
  - `lastThirtyDays` gives the 30 finished days before today.
  - `busiestWeekday` averages each weekday over those 30 days and compares it with every other day. It returns nothing under 30 views, or when no day leads after rounding, so the card never names a day by chance.
  - `deltaWords` gives "12% More", "4% Fewer" or "About the Same", plus a full sentence for screen readers.
- **View:** `components/signed-in/owner/InsightsView.tsx`.
  - **Header:** eyebrow `My Business · {name}`, h1 Insights, one sentence, and the period chips. The chips are 44px, Title Case, and ink when chosen. Their names still contain "7 days".
  - **Filled:** in this order:
    - the busiest-day card, with a Secondary button that goes to Posts while Happening Now is on, otherwise to Photos;
    - the h2 period heading and four tiles: Page Views, Taps on Your Page (with "N from your storefront"), New Saves and Shares;
    - Page Views by Day;
    - All Time (Saves, Reviews) and Storefront (Item Views, Item Clicks, Top Items);
    - Events and Jobs, Happening Now, What Your Numbers Say, and the Growth card for Starter. None of these use gold.
  - **Thin:** no busiest-day card. On a plan that compares, a line says when changes will show.
  - **Empty:** every period count is 0 and the chart is all zeros. There is one card and no tiles. A live page gets Share Your Page and Add Photos to Your Page. A page that isn't live gets a different line and Finish Your Page.
  - **Free:** the lock page in the new look (`InsightsLocked`).
- **Chart:** `components/signed-in/owner/PageViewsChart.tsx`.
  - The axis text is HTML at 13px. The bars are SVG.
  - Bars for the busiest weekday are Ink; the rest are Edge.
  - A line names the highest and lowest days.
  - The values sit in a hidden table inside a `VisuallyHidden` div. Its rows name the weekday ("Saturday, Dec 19").
  - The 90-day view is by week and the 12-month view by month.
- **Data:** in the new look, the daily rows reach back at least 30 days for the busiest card. Today's view filters them back to the period, so it reads exactly what it did.
- **Storefront note:** shown when the window starts before 2026-11-21: "Item clicks before Nov 21, 2026 were never recorded."
- **Title Case:** the Empty title is "Your Numbers Start with Your First Visit", because the repo's Title Case guard keeps "with" lowercase.

### Bug Logged: Total Views

`listings.view_count` is never written. No code path or trigger increments it, and the entitlement guard (`20260926000000_listings_entitlement_guard.sql`) rejects any owner change to it, so it reads 0 or a stale seed. The Locations tool (`locations/page.tsx`) reads it too, for each location's views. The new look hides the tile. Today's view still shows it, unchanged, until the flag flips. The fix is to either remove the column or back it with the `entity_analytics_daily` sum. That's a separate ticket if wanted.

### Tests

`tests/signed-in-insights-424.test.ts`, 29 tests:
- the weekday average (padded, Sunday wrap, minimums);
- the delta words;
- `pagePeriodCounts` filtering saves to `action = save`;
- the chart (HTML axis, hidden table, weekday rows);
- the view in Filled, Thin, Empty (live, not live, and quiet after earlier visits), Starter and Free;
- Empty keeps the period h2 the e2e names (TA-16);
- the chips;
- the page's flag branch;
- no gold, em dash or text under 12px in the new files.

### Walk (`qa/walk-424-2026-12-22`, local next dev on staging data)

- **Flag on, ALL PASS.**
  - Filled (Starter, busiest day Sunday), Thin (Growth: 30 days and 90 days), Empty (vendor with no rows), quiet period (Thin page on 7 Days) and Free lock, each at 320, 390 and 1440.
  - Checked: one h1 "Insights", no sideways scroll, nothing under 12px, targets of 44px or more, no gold at rest, at most one Primary.
  - Chart: the axis is HTML at 13px with no SVG text, and the hidden table names the weekday.
  - The "7 Days" chip moves the h2 to "Last 7 Days".
- **Flag off, ALL PASS:** the HTML is identical to origin/main for all four pages.
- **Walk-found fix:** on 7 Days, the Thin page went Empty and lost the period h2. The e2e test TA-16 needs that heading. It also wrongly said "no one has opened it yet".
  - Empty now keeps the h2.
  - If the page has had views before (any `entity_analytics_daily` row with page_views > 0), the card reads "No Page Views in the {Period}".
- **Seen on staging, not changed:** the tiles count live `analytics_events`, while the chart and busiest day read the nightly rollup. The two can disagree on staging (tile 14 views, chart busiest day 24), because test events there were pruned. The old page has the same split.
