# Ticket 312: Find Local Photographers and Videographers

**Status:** Merged #458 (`a0e6069`) 2026-12-03, founder "merge #457, #458 and #459". Prod deploy success; `/api/health` 200 and `/api/health/flows` 5/5. Code only, no migration. The sorting guide's photographer answers were moved to Photography & Videography by 313.

## Why

Founder 2026-12-03: when owners need better photos or video, point them, free, to the local photographers and videographers listed on The BLACQList.

Ticket 300 already showed a Find a Creative note under the photo upload, but:

- The photographer link used `photography`, a child of Creative & Media. Photographers are filed under the parent `photography-videography` (portrait, wedding, event, commercial and real estate photography, content and reels). The link reached none of them.
- Links used the page's city only, and only from the finish view. The old media page, the banner, Happening Now posts and video never knew the city, so they went to the national list.
- The city filter is a strict city match, so a photographer who lives one city over never shows.
- There was nothing next to the video upload.

## What Changed

| Where | Change |
| --- | --- |
| `components/dashboard/FindACreative.tsx` | Photographers & Videographers → `photography-videography` (Discover includes its subcategories). `creativeHref(category, citySlug?, near?)`: the page's map point gives `/discover?category=…&lat=…&lng=…&radius=25` (coordinates rounded to 3 decimals, as Near You does); else `/discover/[citySlug]?category=…`; else `/discover?category=…`. New `toCreativeNear` reads a stored point and drops a missing or out-of-range one. Copy below. |
| `lib/listings/finishData.ts` | Reads `lat, lng` from the business details row; new `near` on `FinishData`. |
| `components/listings/PageFinishView.tsx` | Passes `near` to the photos card and the city and point to the video section. |
| `components/dashboard/MediaGrid.tsx`, `BannerEditor.tsx` | Optional `near` (and `creativeArea` on `BannerPanel`), so the banner line and the upload note are local too. |
| `components/dashboard/PostsManager.tsx`, `app/dashboard/pages/[entityId]/posts/page.tsx` | The posts page reads the city and point; the soft line under Add an Image is local. |
| `components/dashboard/VideoSection.tsx` | New soft line at the bottom of the Video card. |
| `app/dashboard/pages/[entityId]/media/page.tsx` | Events and jobs: reads the city (they have no map point). |
| `app/(public)/guidelines/page.tsx` | Photographer link → `photography-videography`. |

All new props are optional; leaving them out gives the national list, as before.

**What the owner sees:**

- Full note (under the photo upload, and after answering No to the flyer question): **Need Better Photos or Video?** "Find local Photographers & Videographers and Graphic Designers on The BLACQList."
- Soft line (banner, photo upload, Happening Now image, video): "Need better photos or video? Find local Photographers & Videographers on The BLACQList."
- "local" shows only when the link is filtered to the page's point or city.
- A page with a map point opens Discover with the category chip and "Within 25 Miles". If none are that close, the empty page offers Browse Every Business, which keeps the category and drops the distance (25 is the widest radius, so there is no Search a Wider Area).

**Tests:** `tests/find-local-creatives-312.test.ts` (12 tests): the two slugs and labels; 25-mile link with rounded coordinates and no city filter; the link parses whole with `parseLocationFromQuery` and passes `searchSchema`; city fallback (no point, broken point, out of range); national fallback; `toCreativeNear` with numbers, numeric strings and bad values; full and soft copy, and no "local" on the national list. Updated `real-photos-300` and `community-guidelines` for the new slug and title. Also run: `banner`, `edit-tabs`, `photo-albums`, `extra-buttons`, `business-levels`, `owner-site-import`.

## Left As Is

- **Owners filing themselves under `photography` or `videography-film`.** The add-a-business sorting guide (`lib/categories/sorting-guide.ts`) still offers those two Creative & Media children for photographers and videographers, and Discover's category filter takes one slug (that category plus its direct children). Anyone filed there is missed by the new link. The seed and `scripts/data` listings use only `photography-videography` (4 published in `scripts/data`, none under the other two). Live counts were not checked. Fix later by pointing the sorting guide at the `photography-videography` subcategories, or by a multi-category filter; neither is in this ticket.
- Discover's Near You text reads "within 25 miles of you", measured from the owner's page rather than the visitor. True enough for an owner at their business; not reworded.
- Events and jobs have no map point, so their media page uses the city.
- Service-area pages with no map point fall back to the city or the national list.
