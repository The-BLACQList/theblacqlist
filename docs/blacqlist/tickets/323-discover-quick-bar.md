# Ticket 323: Discover Quick Bar

**Status:** Merged #474 (`f0af69c2`) 2026-12-06 with the founder's OK, after 322. Code only, no migration. Ticket 326 changed the Creators row to the crafts and showed Near Me on every tab.

## Why

On 2026-12-06 the founder asked for a Discover page and filter layout built for ease of use. Before this ticket, Discover opened on a tall photo banner, then a search bar, then a left sidebar of 12 filter sections on desktop (a Filters sheet on phones), with a sort select and How Ranking Works beside the count. On a phone the first card started below the first screen.

**Founder picks (2026-12-06):**

- **Discover layout A, the Quick Bar.** One row of the filters people reach for most, different per tab, with All Filters pinned at its left.
- Tabs from 322 stay: Businesses · Creators · Events. Jobs stays off.

## What Changed

### The page

| Where | Change |
| --- | --- |
| `app/(public)/discover/(index)/page.tsx` | The photo banner is gone. The page opens on the search bar and the tabs; the title ("Discover", or the door's name, such as "Professionals") is one line from `md` up and for screen readers only on phones, where the tabs say where you are. The search box names the tab ("Search Businesses…"). No sidebar at any width: the grid runs 4 across on desktop. |
| `app/(public)/discover/[citySlug]/page.tsx` | Same Quick Bar and results line. The city title is one line (`text-xl` on phones), and the breadcrumb and metro show from `md` up. The search box says "Search Businesses in Atlanta…". Happening Now stays where it was. |
| `components/discovery/DiscoverBanner.tsx` | Data only now. `bannerPhotoFor` stays (the home avenue tiles use it); `discoverTitle` gives the one-line title. |
| `components/discovery/DiscoverTabs.tsx` | 40px tall on phones (was 48), 48px from `md` up. |

### The Quick Bar

`components/discovery/QuickBar.tsx`, rules in `lib/listings/quickBar.ts`.

| Tab | Row 1 (after All Filters) | Row 2 |
| --- | --- | --- |
| Businesses | Near Me · Open Now · How You Get It ▾ (Visit Them, They Come to You, Online & Shipped, Pop-Ups & Markets) | Category groups, busiest first, swipe sideways. A group opens its subcategories in a third row; tapping the picked subcategory goes back to the whole group. A home door's collection narrows the row to its own groups (Professionals → Professional Services, Legal & Financial, Healthcare, Technology). |
| Creators | Niche ▾ · Platform ▾ · Open to Partnerships | The creator kinds (Influencers, Video Creators, Podcasters, Streamers, Writers & Newsletters). |
| Events | Near Me · Online | None. |

- **All Filters (n)** stays pinned at the left while the row scrolls. The number counts every filter set: each picked value once, How You Get It once per word, Near Me once. Search words and sort are not filters.
- With counts, a category with nothing in it hides unless it is the pick. If the count call fails, every category shows (being able to filter beats a tidy row).
- **Near Me** asks the browser for a location and reads "Near Me · 10 mi" when on; tapping it again turns it off. If the browser says no, one short line under the bar says why. The city picker is in All Filters.
- Every quick filter applies on tap and shows pressed (filled black).

### All Filters

`components/discovery/AllFiltersSheet.tsx` opens a bottom sheet on phones and a right panel on desktop. It holds the old sidebar's sections (`components/discovery/FacetSidebar.tsx`), per tab:

Near Me · Category · How You Get It · Open Now · Open to Partnerships · Has Deals · Price · Level · City · the attribute groups · Where to Buy · Trust Level.

- **Type is gone.** The tabs and the door collections do that job now (322).
- **Level moved here** from under Type.
- **More Filters is gone.** Its sections sit in the one list.
- The footer has **Clear All** and **Show N Results**. Filters apply as they are tapped, so the count is live; Show N Results closes the sheet.

### Chips, count and sort

| Where | Change |
| --- | --- |
| `components/discovery/ActiveFilterChips.tsx` | **Chips only for picks:** anything the bar already shows pressed gets no chip (`barShown`). A pick the bar cannot show (a creator category on Businesses from an old link, an old non-online location type on Events) keeps its chip. Chips are 14px text, 36px tall. On Discover, Clear All shows with one chip and clears the bar's picks too. /events and /search keep the old behaviour. |
| `components/discovery/DiscoveryGrid.tsx` | New `controls` and `tab` props. With controls the results line reads "312 Results · Sort: Best Match ▾" ("23 Upcoming" on Events). Without them (/events, /search, /how-ranking-works, the city type pages) it reads as before, with How Ranking Works beside the count. |
| `components/discovery/SortMenu.tsx` (new) | Sort as a small menu: Best Match (was "Relevance"), the other orders, Nearest when a location is set. **How Ranking Works** sits at the bottom of the menu. The footer link stays. |
| `components/discovery/QuickMenu.tsx` (new) | The small menu behind How You Get It, Niche, Platform and Sort. Closes on a tap outside, Escape (focus goes back) or scroll. |
| `components/discovery/useLocate.ts` (new) | The browser location step, shared by Near Me in the bar and in All Filters. |

### Removed

`MobileFilterSheet.tsx`, `SortDropdown.tsx`, `MoreFilters.tsx`, `moreFiltersCount.ts` and `tests/more-filters-count.test.ts`.

## Tests

- `tests/discover-quick-bar.test.ts` (new, 26 tests): category rows per tab (busiest first, empty hides, the pick always shows, door narrows, old link outside the door), `categoryOnBar`, chips only for picks per tab, the All Filters count, "N Results" / "1 Result" / "N Upcoming", Best Match, All Filters categories and attribute groups per tab, the one-line title, and the call sites (no sidebar, no banner, Sort holds How Ranking Works, tour anchors kept).
- Updated: `tests/business-levels.test.ts` (Level is in All Filters), `tests/discover-jobs-follow-flag.test.ts` (no Type list, so no Jobs option and no switch on the pages; the query still drops job rows), `tests/where-sold.test.ts` (the flag reaches All Filters through the bar).
- Full suite: 350 files, 6934 tests pass, 328 skipped. `tsc` and `eslint` clean.
- Preview shots at 375 and 1280: `software-agent-bundle/projects/theblacqlist/qa/322-325-2026-12-06/`.

## Left As Is

- **Events date row (This Week · This Weekend · This Month) and Sort: Soonest.** The search has no date filter or date sort yet; both need a search change. Events already hides past events nightly.
- **`e2e/discover-filters.spec.ts`** still drives the old sidebar ("Discovery filters" region, More filters, Type). It was already behind the UI before this ticket and is not in CI (CI runs 6 of 43 specs). Rewrite it against the Quick Bar after launch.
- **The bar does not stick** to the top while scrolling.
- **Shared filters across tabs.** A filter set on one tab is dropped when you switch tab (322's tabHref rule).
