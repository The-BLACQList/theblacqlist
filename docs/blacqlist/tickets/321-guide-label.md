# Ticket 321: Guide Label

**Status:** Open PR, code only (no migration). Merge needs the founder's per-PR OK. The freeze starts Mon 7 Dec, so if there's no OK before then, it waits until after the D0 watch.

## Why

Both launch guides ("Reviews That Do Real Work" and "Start Here: Your First Week as an Owner") are not about a city, yet each showed a gold "CITY GUIDE" label. The label was fixed text on every guide page. Creative flagged it while using the guide captures for round 9; the founder approved the change in Creative's session.

Marketing's wording (decision `dec_ticket-321-guide-wording-no-city-label-g_aabcdb`, 2026-12-05):

- **"Guide"** for any guide with no city. **"City Guide"** only for a guide about a city.
- **/guides** and its links say "Guides", not "City Guides". The heading "Your Insider Guide to Black-Owned America" stays.
- **The /guides URL stays.**
- **Don't add risk** before the freeze. A per-guide label (for example "Owner Guide") would need a new column, a migration on both databases and an admin field, so it's left for after launch.

## What Changed

| Where | Before | After |
| --- | --- | --- |
| Guide page gold label (`app/(public)/guides/[slug]/page.tsx`) | CITY GUIDE on every guide | GUIDE, or CITY GUIDE only when the guide has a city (`lib/editorial/guide-label.ts`) |
| Guide page fallback description | A city guide to Black-owned businesses … | A guide to Black-owned businesses on The BLACQList. |
| /guides tab title | City Guides \| The BLACQList \| The BLACQList (doubled by the root title template) | Guides \| The BLACQList (the page now sets just "Guides"; the template adds the rest) |
| /guides gold label | City Guides | Guides |
| /guides intro and search description | … in cities across … | Guides to finding, reviewing and running Black-owned businesses across the US. |
| Home rail heading (`components/home/EditorialRail.tsx`) | More Stories &amp; City Guides | More Stories &amp; Guides |
| Home rail screen-reader label | … stories and city guides … | BLACQLight stories and guides, horizontally scrollable |
| Footer link (`components/nav/public-footer.tsx`) | City Guides | Guides |

- Both launch guides have no city (`scripts/seed-editorial-launch.ts`), so both now read GUIDE.
- No database change. The label is worked out from the guide's existing `city` field.

## Checks

- `tests/guide-label-321.test.ts` is new: the label rule (city vs none, blank city counts as none) and the new wording on the guide page, /guides, the home rail and the footer.
- `npx tsc --noEmit`, eslint and prettier --check on the changed files, `npx vitest run` (all pass).
- PR Preview: /guides and both launch guides return 200. Both guide tops were retaken from the Preview as `_v2` captures for Marketing (req_product-captures_88fc13).

## Left As Is

- **Per-guide label** (for example "Owner Guide", "Reviews Guide"). Needs a DB field, a migration and an admin input. After launch.
- **Admin text** under `app/admin/guides/*` that says "city guide", and the form placeholder "e.g. Atlanta City Guide". Admin only, not public.
- **The /guides empty state** "City guides coming soon". It isn't shown while guides are published.
- **The /guides URL.** Kept, per Marketing.
- **Doubled tab titles elsewhere.** The root layout's title template adds " | The BLACQList", and about 20 pages also put it in their own title, so their tabs read "… | The BLACQList | The BLACQList". That includes each guide page (`${title} | The BLACQList`). It was already like this; only /guides is fixed here. A sitewide sweep is for after launch.
