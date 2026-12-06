# Ticket 325: Choose Your Look, Starter and Up

**Status:** Merged #473 (`a3bb29e8`) 2026-12-06 with the founder's OK, after 324. Migration `20261217000000_listings_page_look.sql` applied to staging, then prod on the founder's "run the prod migrations" (2026-12-06).

## Why

On 2026-12-06 the founder asked for paying businesses to "choose from the 3 layout/hero header types, but the page is still adjusted to their business/category (menus where appropriate, etc.) so users have a say in the layout of their 'website'".

**Founder picks (2026-12-06):**

- **1A, the look names:** Big Cover, Side by Side, Photo First.
- **3A, the sections:** the sections come from the category (ticket 324), whatever the look.
- **4A, the plan line:** Starter says "The full page, in the look you choose".
- **Who:** any look, Starter and up.

## The Three Looks

| Look | Stored As | The Top of the Page | Second Button | Suggested For |
|---|---|---|---|---|
| Big Cover | `cover` | One wide cover photo with the name on it | Visit, in the Visit chapter's words (Hours and Directions, See the Service Area…) | Food, Shops, Community, Anything Else |
| Side by Side | `split` | Name, one line and a button beside a photo, then a numbers strip. On phones the photo sits on top. | The services or menu (See the Menu, See Services…) | Appointments, Professionals, Trades & Home |
| Photo First | `photo` | The work up top in a photo grid, the name underneath | The work or gallery (See the Work, See the Gallery…) | Beauty, Creative Work, Event Services & Entertainment, Creators |

The look changes only the top of the page. The sections under it, their names and their order stay the category's (ticket 324).

## Who Can Choose

- **Starter, Growth, Premium:** pick any of the three in the editor. The page shows the pick.
- **Free:** sees the three looks locked ("Comes with Starter", See Plans). The page shows the suggested look.
- **Nothing picked (`page_look` is null):** the suggested look for the category. Every page is in this state after the migration.
- **Dropping below Starter:** the saved look is ignored, not deleted. Coming back to Starter brings it back.
- **The full page rules are unchanged:** Starter+, a cover, 4 approved photos and a description (tickets 231, 239). A page without the full page has no look to choose.

## What Changed

| Where | Change |
|---|---|
| `supabase/migrations/20261217000000_listings_page_look.sql` (new) | `listings.page_look text null`, checked to `cover`, `split` or `photo`. No default, no RLS or grant change. The owner writes it through the existing "owners update their own listings" policy. The header has the DOWN plan. |
| `lib/stripe/features.ts`, `plans.ts` | `choose_page_look` at Starter. Starter's plan line (4A). |
| `lib/entity-page/look.ts` (new) | `resolveLook()`: the saved look on Starter and up, the suggested look otherwise, including for null or an unknown value. `isPageLook`, the second button per look. |
| `lib/entity-page/page-look.ts` (new) | `loadPageLook` for the listing page and `loadPageLookPanel` for the editor. Each runs its own small query, fail-soft: before the migration they return null and the page shows the suggested look. |
| `lib/actions/dashboard/setPageLook.ts` (new) | Save Look. Owner only, Starter and up only, one of the three values. |
| `components/entity-page/chapters/heroes/` (new) | `CoverHero`, `SplitHero`, `PhotoHero`, `HeroActions`, `LookHero`. The three sample heroes are moved out of their pages, so any look renders inside any page. The sample pages keep their own hero exactly (tested on the markup). |
| `StorefrontChapters`, `ProfessionalChapters`, `CreativeChapters` | Take a `hero` slot; without one they render their own hero as before. |
| Listing route | Reads `page_look`, resolves the look and passes `LookHero`. `?look=` previews another look, **for the page's owner only**. Everyone else always gets the saved or suggested look. |
| Editor (`app/dashboard/pages/[entityId]/edit`, `PageLookPanel`) | A Page Look panel beside the banner, with three cards. The suggestion is tagged "Suggested for {Category}", plus Save Look and Preview Page. It shows when the full page is on in prod (`FEATURE_LISTING_CHAPTERS`) and always off prod. The add-business finish screen has no picker. |
| Banner previews (`lib/media/banner.ts`, `BannerEditor`, `MediaGrid`) | One frame per look: Big Cover (Computer) 2.6, Big Cover (Phone) 1, Side by Side (Computer) 0.87, Photo First (Phone) 0.8, then the Discover card and share card. The look frames are each look's narrowest box, measured on the Preview: Side by Side is 0.87 at 1280, 1.07 at 1440 and 1.22 on a phone. Photo First is 0.8 on a phone and runs full width on a computer (1.74–1.96), inside the Big Cover frames. Every frame still shows the whole safe zone. |
| `/example/{variant}?look=` | Shows each sample page in any look; the sample switcher keeps the look. |
| For Business | Each sample card names its look. |
| `lib/supabase/types.ts` | `page_look` on `listings` (hand edit). |

## The Migration

- **File:** `supabase/migrations/20261217000000_listings_page_look.sql`.
- **Effect:** `ADD COLUMN` with no default is a catalog-only change. The CHECK scans `listings` once, about 800 rows. Every row stays null, so applying it changes no page.
- **Re-runnable:** `ADD COLUMN IF NOT EXISTS`, `DROP CONSTRAINT IF EXISTS`.
- **Tested:** on local Homebrew Postgres 14 with `tests/migrations/listings-page-look.test.ts` (3/3: adds the column with existing rows null and only the three values allowed, re-applies cleanly keeping a saved look, rolls back with the header's DOWN plan).
- **Not applied** to staging or prod. Apply as GATE-DATA after both PRs merge: staging first, then prod.
- **DOWN:** drop the constraint, then the column (in the file's header). With ticket 325's code still live after a rollback, every page shows its suggested look and Save Look says it couldn't save.

## Who It Changes in Prod

**0 pages.**

- **Read-only prod count, 2026-12-06:** every published non-event, non-job listing is Free (774 business, 2 creative, 1 professional). No page has the full page, so none can show or choose a look.
- **Before the migration:** the code runs; no look can be saved, and every full page shows its suggested look.

## Checked on the Preview (2026-12-06)

- **Screens:** the three samples in each look at 375 and 1280, the Page Look panel (Free locked, Starter), and the 324 sections on three Premium staging demo pages. Saved in the bundle at `projects/theblacqlist/qa/322-325-2026-12-06/`.
- **E2E:** `e2e/example-chapters-brand.spec.ts` run against the Preview: 48/48 passed. The spec covers 3 looks × 3 samples × 375/1280, and checks the hero's look, one h1, the photo's size, Jost, the 14px floor, the grey floor, gold on dark and 4.5:1.

## Tests

- **`tests/page-look.test.ts` (22):** the plan gate, `resolveLook`, the second button per look, Side by Side's numbers, the samples keep their hero, every look renders one h1, and the wiring (route, loader, Save Look, banner frames, For Business cards).
- **`tests/migrations/listings-page-look.test.ts` (3):** local Postgres only.
- **Updated:** `tests/banner.test.ts` (frames and ratios), `tests/plan-copy.test.ts` (the Starter line).

## Left As Is

- **Ticket 310's doc and index row** still name the old "Your Page (Computer/Phone)" banner frames. They are history; the frames are now "Big Cover (…)".
- **The e2e brand spec isn't in CI's scoped list** (true before this ticket). It was run by hand against the Preview.
- **The signed-in editor** was not shot on the Preview, because a staging session needs keys agents don't read. The panel was rendered on the Preview's CSS instead.
- **Owner preview for Free:** `?look=` on a Free owner's page still shows the suggested look, because the plan rule applies to previews too.

## Merge Order

1. Ticket 324 (#471).
2. This ticket (#473).
3. The migration: staging, then prod, as GATE-DATA.

The app runs safely with or without the migration.
