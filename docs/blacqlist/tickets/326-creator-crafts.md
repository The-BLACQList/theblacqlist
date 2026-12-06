# Ticket 326: Creators Means People Who Make Work

**Status:** Merged #476 `83ac3ff9` 2026-12-06. Migration `20261219000000_creator_crafts.sql` (two new subcategories) live on staging and prod 2026-12-06, on the founder's "run the prod migrations".

## Why

On 2026-12-06, after 322–325 shipped, the founder said: "I want creators to include people who create, like photographers, designers, dancers, singers, artists, etc."

Under 322's rule 2A, a photographer hired by clients was a Business. So the Creators tab held only the Creators & Influencers group (0 pages in prod), and photographers, designers and artists sat on Businesses beside restaurants and plumbers.

**Founder picks (2026-12-06):**

- **"People who make work."** A Creator is a person whose work or talent you hire or follow. Craft categories move to the Creators tab. Places stay on Businesses: museums, theaters, dance studios, bookstores, printing, branding.
- **"Add 2 new ones."** Musicians & Singers and Dancers & Choreographers, under Creative & Media.
- **"Creators only + a pointer."** Craft pages show on Creators only. A Businesses search that also matches Creators says so: "9 Matches in Creators →".
- **"Tonight, before the freeze."** Build and merge Sun 6 Dec.
- Then: "make sure the avenue cards on the home page also resolve to the proper place."

## What Moves

| On the Creators tab | Stays on Businesses |
| --- | --- |
| Photography & Videography (the group and all 8 subcategories) | Museums & Galleries, Theater & Performing Arts, Dance Studios |
| Graphic Design, Web & App Design, Visual Art & Illustration, Music & Recording (Creative & Media) | Printing & Signage and the rest of Creative & Media |
| Musicians & Singers, Dancers & Choreographers (new) | DJs & Live Music, clubs, Makeup Artists |
| Authors & Writers, Poetry & Spoken Word | Bookstores, Independent Publishers, Self-Publishing Services |
| Creators & Influencers (the group and its 5 subcategories) | Branding & Marketing, Social Media & Marketing, Interior Design |

**Prod on 2026-12-06:** 14 published pages move: Videography & Film 4, Portrait Photography 3, and one each in Commercial Photography, Wedding Photography, Web & App Design, Visual Art & Illustration, Music & Recording, Authors & Writers, Poetry & Spoken Word.

No row is re-typed. A page keeps its `entity_type` and its URL. The category alone puts it on Creators.

## What Changed

| Where | Change |
| --- | --- |
| `lib/listings/type-shortcuts.ts` | `CREATOR_TAB_GROUP_SLUGS` (two groups, all children), `CREATOR_CRAFT_SLUGS` (single subcategories), `CREATOR_TAB_LINK_SLUGS` (every slug, for places with no tree), `isCreatorTabCategory`, `isCreatorTabLink` (resolves retired 313 slugs first), `creatorTabCategoryIds`, `businessesCategoryIds` (now without them) and `BUSINESSES_TAB_TYPE`. `TYPE_CATEGORY_SLUGS.creator` is unchanged: it still feeds the featured buckets and the creator page path. |
| `lib/listings/kind.ts` | `listingKind(entityType, categorySlug?, parentSlug?)`: a page under a Creators-tab category is a Creator. `?type=creative` maps to the Creators tab. |
| `lib/listings/facets.ts` | **Creators:** `p_entity_type='creator'` plus every Creators-tab category id. **Businesses:** the sentinel `'__by_category__'` plus every other category id. The RPC matches `entity_type = p OR category_id = ANY(ids)`, so with `'business'` a business-typed photographer would match on type and show on both tabs. The sentinel matches no row, so only the category decides. With no category tree (a failed read) it falls back to `'business'`. No SQL change. |
| `lib/listings/query.ts` | `offTab` on Businesses also drops rows filed under a Creators-tab category, sponsored slots included. On Creators it drops events and jobs: a concert filed under Music & Recording belongs on Events, not among the musicians. |
| `lib/listings/discover-params.ts`, `proxy.ts` | An old `/discover?category=<craft>` with no tab or type redirects to `?tab=creators&category=…`. |
| `lib/listings/url.ts` | A card's category chip for a craft links to `?tab=creators&category=…` straight away. The guidelines page links use it too. |
| Quick Bar (`lib/listings/quickBar.ts`, `components/discovery/QuickBar.tsx`) | **Creators row:** Photography & Videography (one pill, its kinds in the second row), Graphic Design, Web & App Design, Visual Art & Illustration, Music & Recording, Musicians & Singers, Dancers & Choreographers, Authors & Writers, Poetry & Spoken Word, then the creator kinds. A slug missing from the tree is skipped. **Businesses:** no Creator group, and Creative & Media, Arts & Culture and Books & Publishing keep only their places (Poetry & Spoken Word sits under Arts & Culture, Authors & Writers under Books & Publishing). All Filters follows the same split. Near Me shows on every tab. |
| Pointer (`lib/listings/creatorsPointer.ts`, `components/discovery/CreatorsPointer.tsx`) | On Businesses with search words, one count-only call runs the same search on Creators (keeping q, city and Near Me, as the tab link does). At 1 or more it shows "1 Match in Creators →" / "9 Matches in Creators →", linking to that search on Creators. A failed count is 0 and shows nothing. On /discover and every city page. |
| Home (`app/page.tsx`, `components/home/TheAvenues.tsx`, `lib/listings/homeDoors.ts` new) | The Creatives door opens `/discover?tab=creators`. Every door and category tile is counted the way the page behind it searches (table below). |
| Map (`lib/map/filterListings.ts`, `components/map/MapExplore.tsx`) | `mapListingKind`: a pin under a Creators-tab category is a Creator, so the map's Creators chip shows photographers and designers, and Businesses does not. |
| `components/discovery/facetConstants.ts` | The Creative collection chip is gone from Businesses (its pages are on Creators). |
| `components/dashboard/FindACreative.tsx` (312) | Links add `tab=creators`. |
| Copy | Creators empty state: "Photographers, designers, artists, musicians, dancers, writers and online creators show here once their pages are approved." Add chooser, A Business: "…Photographers, designers, artists, musicians and dancers start here too, and show under Creators." A Creator Page: "You build an audience online: influencers, video creators, podcasters, streamers, newsletter writers. 18 and over." |
| Search words | `lib/search/categoryKeywords.ts`: Musicians & Singers (vocalist, rapper, songwriter, recording artist), Dancers & Choreographers (choreography, backup dancer). "Singer", "musician", "dancer" and "choreographer" are answered by the new categories' own names. Help Me Choose guide (`lib/categories/sorting-guide.ts`) lists both under Creative Work; "dancer" offers Dancers & Choreographers first, then Dance Studios. |
| Sections | Both new subcategories inherit Creative & Media's family (The Work, Commissions; Photo First). |

### Home doors and tiles

| Door | Opens | Counts |
| --- | --- | --- |
| Brick & Mortar | Businesses, Visit Them | Business kinds under a Businesses category, location physical or hybrid |
| Products & Services | Businesses, They Come to You + Online & Shipped | Same, location service area, virtual, national or hybrid |
| Professionals | Businesses, Professionals chip | Professional pages, minus any under a Creators-tab category |
| Creatives | Creators tab | `creator` pages plus every page under a Creators-tab category, except events and jobs |
| Events | Events tab | Event pages |
| Category tiles | `/discover?category=<group>` | Photography & Videography and Creators & Influencers open Creators and count the whole group. Any other group opens Businesses and counts only its places (Creative & Media leaves out Graphic Design and the rest). |

## Migration

`supabase/migrations/20261219000000_creator_crafts.sql` inserts Musicians & Singers (`c0000002-0006-0000-0000-000000000011`) and Dancers & Choreographers (`…012`) under `creative-media`, copying the group's roles. The ids match `supabase/seed.sql`. `ON CONFLICT (slug) DO NOTHING`, so a re-run is a no-op. A database without the group gets nothing. The DOWN plan is in the header (move any listings out, then delete both).

## Tests

- New `tests/creator-crafts-326.test.ts` (31): kind by category, both tab searches (sentinel, fallback), old-link redirects, card chips, Quick Bar rows and tree per tab, map chips, every home door and tile count, the pointer label, render and wiring, seed rows and link slugs.
- New `tests/migrations/creator-crafts.test.ts` (3, local Postgres): lands under the group with its roles, re-run, no group, DOWN.
- Updated: `discover-tabs`, `constraint-drift`, `category-reshape-313` (199 subcategories), `find-local-creatives-312`, `real-photos-300`.
- Full suite: 353 files passed, 41 skipped; `tsc` clean; lint 0 errors.
- Preview walk (staging data, 2026-12-06): every door and tile number equals the Results line on the page it opens (Brick & Mortar 856, Products & Services 95, Professionals 105, Food & Dining 372, Arts & Culture 67…). Old craft links and `?type=creative` redirect to Creators. "photographer" on Businesses: 5 places that mention it, and "15 Matches in Creators →", which opens 15. The walk found the Creatives door counting a staging demo job under Graphic Design; the event and job rule above fixed it.

## Left As Is

- Both new subcategories start empty. An admin moves singers and dancers in when they join.
- `TYPE_CATEGORY_SLUGS.creator` and the creator page path still mean the Creators & Influencers group. A craft page keeps the business page layout.
- The Results line on either tab still counts an event filed under one of its categories, though the cards leave it out (jobs are off, so the search drops them). Prod has no published events or jobs today. An exclude argument in the search SQL makes it exact, after launch.
- The Quick Bar hides a category with no pages, so Musicians & Singers and Dancers & Choreographers appear once someone is filed there.
