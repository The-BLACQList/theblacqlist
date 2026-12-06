# Ticket 322: One List: Businesses, Creators, Events

**Status:** Merged #472 (`e4a51eb6`) 2026-12-06 with the founder's OK. Migration `20261218000000_event_services_rename.sql` applied to staging, then prod on the founder's "run the prod migrations" (2026-12-06). Ticket 326 later moved photographers, designers, artists, musicians, dancers and writers to the Creators tab (see the 2A notes below).

## Why

On 2026-12-06 the founder asked to sort out "the filtering/labeling of a Business, Service, Professional, Creative/Creator (these should essentially be the same), events, and where Influencers/content creators fit. I don't want users to be confused."

Before this ticket, Discover's Type filter mixed three different questions in one list: what kind of page it is (Business, Creator, Event), what field it is in (Professional, Creative, Service) and how a shopper gets it (Product). A photographer could be a Business, a Creative or a Service, depending on which link a shopper came from.

**Founder picks (2026-12-06):**

- **Three kinds, three tabs.** Discover has Businesses · Creators · Events. Jobs stays off.
- **Businesses are sorted two ways:** by Category, and by **How You Get It**.
- **Creators** get their own tab.
- **Events** get their own tab, for dated events only.
- **"Events & Entertainment" becomes "Event Services & Entertainment".** The slug stays `events-entertainment`.
- **Home doors** keep their six names and art. Only where they lead changes.
- **2A:** someone hired by clients to make work is a Business. Someone who builds their own audience and partners with brands is a Creator.
  - **Replaced the same day by ticket 326.** The founder: "I want creators to include people who create, like photographers, designers, dancers, singers, artists, etc." A Creator is now a person whose work or talent you hire or follow, so craft pages show on Creators only. Places (museums, theaters, dance studios, bookstores, printing) stay Businesses.

## What Changed

### Three kinds

| Where | Change |
| --- | --- |
| `lib/listings/kind.ts` (new) | `listingKind(entity_type)` folds every stored type into `business`, `creator` or `event`. `DISCOVER_TABS` holds the three tabs with their labels. `parseDiscoverTab`, `tabEntityType` and `legacyTypeTab` sit beside it. |
| `lib/listings/tabHref.ts` (new) | Builds a tab's link and keeps the place (city, near me) but drops filters that belong to another tab. |
| `components/discovery/DiscoverTabs.tsx` (new) | The tab row on /discover and on every city's Discover page. Businesses is the default and is left out of the URL. Creators is `?tab=creators` and Events is `?tab=events`. |
| `components/discovery/TabEmptyState.tsx` (new) | A Creators or Events tab with nothing on it says "No Creators Yet" or "No Events Yet", with a Browse Businesses button. It is never a dead end. A search or filter that matched nothing still gets the existing no-results answer. |

### The Businesses tab

- The search sends `p_entity_type='business'` plus every category id except the Creators & Influencers group (`businessesCategoryIds` in `lib/listings/type-shortcuts.ts`). Then `offTab` in `lib/listings/query.ts` removes any creator or event row from both the organic and the sponsored results.
- **No RPC change.** The existing type rule, `entity_type = p_entity_type OR category_id = ANY(p_type_category_ids)`, already does this.
- Professional, Creative, Service and Product are no longer kinds. They become **collections**: shortcuts that narrow the Businesses tab and show as a chip you can remove.

### Old links keep working

The redirects live in `proxy.ts` and are real 307s, on `/discover` and on `/discover/<city>`:

| Old link | Now |
| --- | --- |
| `?type=creator` | `?tab=creators` |
| `?type=event` | `?tab=events` |
| `?type=business` | the bare page (Businesses) |
| `?type=professional`, `creative`, `service`, `product` | unchanged: the Businesses tab with a removable chip |

### How You Get It

Four shopper words over the six stored `location_type` values. The URL keeps the stored values, so the search and every old link are unchanged.

| Word | Stored values |
| --- | --- |
| Visit Them | physical, hybrid |
| They Come to You | service_area |
| Online & Shipped | virtual, national, hybrid |
| Pop-Ups & Markets | traveling |

`hybrid` (a storefront that also ships) sits in two groups. Turning one group off keeps `hybrid` if the other group is still on. `lib/listings/howYouGetIt.ts` holds the toggle, the chips and the chip removal. Discover's filter section and its chips both use it. One chip per word, not per value.

### Event Services & Entertainment

- **Migration** `supabase/migrations/20261218000000_event_services_rename.sql`: one `UPDATE` by slug, safe to re-run, rollback in the header.
- **Also renamed:** `supabase/seed.sql`, the onboarding interest label (`lib/onboarding/interests.ts`) and the test fixtures.
- **Side effect:** the live trigger `categories_search_vector_refresh` (from 20261213000000) rebuilds the search text of every listing in the group. That was 9 listings on prod and 12 on staging on 2026-12-06.
- **Meaning search:** the embedding text carries the group name, so those listings show as stale and re-embed on the next daily embeddings cron. Until then, the old vector still finds them.

### Everywhere else a type was named

| Where | Change |
| --- | --- |
| Home doors (`components/home/TheAvenues.tsx`, `app/page.tsx`) | Brick & Mortar → Visit Them. Products & Services → They Come to You + Online & Shipped. Events → the Events tab. Professionals, Creatives and Jobs are unchanged. Each door's count is now Businesses only, worked out from the same lists as its link. |
| Home hero chip (`components/home/HomeHero.tsx`) | Professionals → `/discover?type=professional`. |
| `/add-business` | With no `?as=` it now asks **What Are You Adding?** (`app/add-business/_components/AddChooser.tsx`): A Business, A Creator Page, and An Event (only while event posting is open, Growth and up). Each card is a plain link. Signed out, the sign-in step still comes first and keeps the choice in `next`. |
| Map (`components/map/MapExplore.tsx`, `lib/map/filterListings.ts`) | The type chips are the three kinds, and only the kinds that have pins. Filtering is by kind. |
| Discover sidebar (`components/discovery/FacetSidebar.tsx`) | Type shows collections only. Type, Level and Where to Buy show on the Businesses tab only. How You Get It replaces the raw location list. Ticket 323 replaces this sidebar. |

## Creators & Influencers Check (2A)

Checked against the 2A rule on 2026-12-06.

- **All five subcategories build their own audience, so all belong under Creators:** Influencers, Video Creators, Podcasters, Streamers, Writers & Newsletters.
- **Social Media & Marketing** (agencies hired by clients) is a Business and stays one.
- **Nothing is in the wrong place.** No move is needed.
- **Ticket 326 (same day) widened Creators** to the crafts as well: Photography & Videography, Graphic Design, Web & App Design, Visual Art & Illustration, Music & Recording, Musicians & Singers, Dancers & Choreographers, Authors & Writers, Poetry & Spoken Word. Social Media & Marketing still stays a Business.

## Tests

- New `tests/discover-tabs.test.ts` covers:
  - kinds, tabs, tab parsing, the old-link redirects (including that a redirected URL doesn't redirect again) and `tabHref`
  - the Businesses category list (Creators & Influencers left out)
  - collections and the map kinds
  - source checks on both Discover pages, proxy, home doors, the hero chip, /add-business, the chooser, the migration, the seed and the interest label
- New `tests/how-you-get-it.test.ts` covers:
  - the four words and their order
  - full coverage of the stored values
  - `hybrid` in two groups
  - the search validator round-trip
  - toggling, chips and chip removal
- **Updated tests:**
  - `tests/constraint-drift.test.ts`: a door's link and its count read the same lists
  - `tests/discover-jobs-follow-flag.test.ts`
  - `tests/map-popup.test.ts`
  - fixtures renamed
- `e2e/cross-browser.spec.ts` (not in CI) now opens `/add-business?as=business`. Its heading check also had to change: it still expected the old lowercase "Add your business", which was out of date before this ticket.
- **Checks run:** `npx tsc --noEmit -p .`, eslint on the changed files, `npx vitest run` (350 files, 0 failures).
- **Migration, on a throwaway local Postgres 14** with the real category triggers from 20261213000000 and a stand-in search-text builder:
  - first run renamed 1 row and rebuilt the search text of the group's listings and its subcategory's listings only
  - a listing in another group was untouched
  - a second run changed 0 rows and rebuilt nothing
  - the rollback restored the old name

## Apply Notes (GATE-DATA)

1. **Order:** apply the migration on staging, then prod, after merge. It is display name only, so the code works before or after it. Until it runs, the group still reads "Events & Entertainment" from the database.
2. **Check:** `SELECT name FROM categories WHERE slug = 'events-entertainment';` should return the new name.
3. **Re-embed:** nothing to run by hand. The daily embeddings cron picks up the 9 prod listings.

## Left As Is

- **Empty tabs on prod.** Prod has no published creator or event pages yet, so both tabs show their empty state until the first ones are approved.
- **One more step to add a business.** A bare `/add-business` now shows the chooser first, one extra click for business owners. Links that already carry `?as=` skip it.
- **The legacy search fallback** (used only when the search RPC fails) puts about 150 category ids in the request URL on the Businesses tab. It works, but the URL is long.
- **`?type=job` while Jobs are off** keeps its current behaviour.
