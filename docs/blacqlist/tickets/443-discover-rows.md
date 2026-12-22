# Ticket 443: The Rows, Loading and the Ranking Note

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #695 `46de1db2`, 2026-12-22; switch off in production
**Depends on:** 442.
**Branch:** main.
**Gates:** GATE-PUBLISH for the How Ranking Works wording. No migration.
**Flag:** `FEATURE_DISCOVER_FOR_YOU`.
**Decision record:** founder, 2026-12-22, Personalized Discover ([plan](../product/discover-personalized-plan.md)): For You, Then More; City Rows for visitors. Board: https://claude.ai/artifact/AUT17ScizUZJCXctb5QYWa

## Why

This is where Discover becomes personal. The risk is a page that jumps while it loads, or a list people can't find.

## Scope

1. **The rows,** between the place line and All Businesses, from 442. A heading, a short line under it when it helps ("Because you saved it", "Added in the last 30 days"; For You always has "From your city, interests and saves"), and See All where a real page exists. For You has no See All. Row titles are real h2 headings in the `TYPE.h2` style.
   - The "More Like {name}" heading shows at most two lines at 320 and 390, then an ellipsis. The full name stays available to screen readers. See All stays on the first line. (Brand: a long museum name took 3 lines at 390 and 5 at 320.)
2. **The card.** The short refresh card with no cover, and the reason with a small icon at the bottom.
3. **Phone.** Two rows, each scrolling sideways with the next card peeking in.
4. **Desktop.** Up to three rows of four cards. A row of three fills the width in three columns, with no gap at the end.
5. **All Businesses.** Its own heading, a line and extra space above it, then today's list and count.
6. **Loading.** The rows this person will get hold their space at the right height: two on a phone, up to three on desktop. Each loading row is the same height as its real row; both reviews caught the list moving 85px on desktop and 18px at 390 on board v5. Give each kind of row one fixed card height, so the space is right before the names are known. The list loads on its own.
7. **Stepping aside.** Any search, filter, sort, Near Me, Cue's picks or later page shows the normal results with no rows and no gap.
8. **Back.** They return to the same scroll spot and the same rows, including after saving on a business page.
9. **How Ranking Works.** Add: "Rows above All Businesses are chosen from your city, interests and saves. Nobody can pay to be in them." Show it only with the flag on.

## Code Facts (main at 3a5d1581)

- `app/(public)/discover/(index)/page.tsx` has one boundary, `DiscoverContent`, whose skeleton is the grid. The rows need a second one beside it.
- `tabIsEmpty` in that file lists most of the "nothing is on" checks. `hasFacetFilters` leaves out `q`, Near Me and `sort`, so check those too.
- `components/entities/DiscoverCard.tsx` draws the refresh card, over `CoverLogoCard`. Add a no-cover option; don't make a third card.
- See All links: the city page for In {City}, that page with the newest sort for New in {City}, and Discover with the category for More Like {place}.
- `/how-ranking-works` is a static page (`revalidate = false`). Its file note says the page changes in the same PR as the ranking.
- Keep `section[aria-label="Discovery results"]`, `[data-tour="save-listing"]` and the Sponsored tracking on the list, not the rows. The tour must still find the first card it wants.

## Build Rules

From the plan: 5–15.

## Done When

- With the flag off, `/discover` and `/how-ranking-works` give the same HTML as main.
- The same address gives the same All Businesses order, count and pages for a visitor and two different members.
- Layout shift from the rows is 0 on a slowed connection at 390 and 1280, for a new and an active member.
- Turning off the row reads still shows the full list.
- Where All Businesses starts is measured at 320, 390 and 1280 and written here.
- Checked on a real phone: sideways scrolling doesn't fight the page scroll. Checked with a keyboard and VoiceOver: rows read as headed lists, and each reason is read with its card.
- The Site Tour still completes.

## Built (2026-12-22)

**Loading.** The page reads the list once and shares it between the filter bar and the list. The list waits up to 1.5 seconds to hear which rows go above it, so it never moves, and never waits for the rows' cards. If that time passes and the list is ready, the page opens with no rows. If the list is slower still, it keeps waiting for the rows, since that costs nothing.

**Card heights.** 18.5rem, or 21.75rem in For You, where the reason needs it. The fullest card (logo, two-line name, distance, tags, two lines of words) fits with nothing cut off. A card with no tags gets a third line of words.

**Where All Businesses starts,** in pixels from the top of the page, on staging data:

| Who | 320 | 390 | 1280 |
|---|---|---|---|
| Visitor with a city | 1002 | 1002 | 1221 |
| New member with a city | 1002 | 1002 | 1221 |
| Member with one interest | 1070 | 1070 | 1289 |
| Active member | 1097 | 1097 | 1672 |
| No city (445 adds the city question) | 216 | 216 | 423 |

**How Ranking Works is built once per deploy,** so after the switch goes on, that page needs a new deploy to show the new line. Its wording waits for GATE-PUBLISH.

**Checked in a browser on staging data:**

- Switch off, with the finished pages compared: `/discover`, a search, Events, Creators and `/how-ranking-works` match main.
- The rows caused no layout shift on a slowed connection at 320, 390 and 1280, for a visitor and for a member with no city, no interests, one interest, and saves.
- The list has the same order and count for a visitor with and without a city, on pages 1 and 2. The list read isn't given the person at all.
- Rows are absent for a search, category, sort, page 2, Creators and Events.
- The Site Tour, on main and on this branch side by side: the seven tests that needed another look all pass here except "owner path: every step, then Claim Your Page", which fails the same way on main. The other 30 passed on this branch.
- Back returns to the same spot and rows, including after saving on a business page. The save changes the rows on the next visit.

**Not checked:** a real phone, VoiceOver, dark mode.
