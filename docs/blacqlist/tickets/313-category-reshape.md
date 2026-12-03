# Ticket 313: Category Tree Reshape

**Status:** Merged #463 (`3c4e8ac`) 2026-12-03, founder "yes 1, 2, 3". Migration `20261213000000` applied on staging, then prod, 2026-12-03 (prod: 0 listings on retired categories, tree two levels, every subcategory has levels, 15 cuisine values). Prod deploy success; `/api/health` 200. Re-embed rides the daily embeddings cron.

## Why

Founder 2026-12-03 approved one map for the category tree (shared by tickets 313–317). The tree had the same job filed twice (Tax Services and Accounting & Tax Preparation; Mental & Behavioral Health, Family Counseling and Mental Health & Therapy), photographers under Creative & Media while the Photography & Videography group sat beside it, law and accounting under Professional Services while Legal & Financial existed, and no home at all for roofers, locksmiths, tattoo shops, doulas or funeral homes. The guide and search words pointed one word at two places ("photographer", "designer", "babysitter") and some single words ("repair", "studio", "food") matched half the directory.

## What Changed

| Where | Change |
| --- | --- |
| `supabase/migrations/20261213000000_category_reshape.sql` | PART 1: two guards on `categories` (tree stays two levels; renaming or moving a category rebuilds its listings' `search_vector`). PART 2: nine re-parents, slug and id kept (`photography`, `videography-film` → Photography & Videography; law, accounting, financial planning, insurance → Legal & Financial; `hr-staffing` → Staffing & Workforce; `pediatric-healthcare` → Healthcare; `cultural-organizations` → Arts & Culture). PART 3: seventeen merges, retired row kept with `is_active = false`; listings (`category_id` and `subcategory_ids`, deduped), category requests, Shop products and sponsored placements move to the kept row. PART 4: renames. PART 5: fourteen new subcategories. PART 6: children on the default `{local}` take their group's levels. PART 7: Cuisine attribute group, 15 values. PART 8: rebuild vectors and check none is empty. Rollback steps in the header. |
| `supabase/seed.sql` | Same tree: 26 groups + 197 subcategories (180 active, 17 retired), 10 attribute groups, 87 values. |
| `lib/categories/retired.ts` (new) | `RETIRED_CATEGORY_SLUGS`, `isRetiredCategorySlug`, `resolveCategorySlug`. |
| `lib/listings/facets.ts` | `resolveFacetParams` maps a retired `?category=` to the kept slug (Discover, `/api/search`, `queryListings`). |
| `app/[citySlug]/[entityType]/page.tsx` | A retired slug gets a permanent redirect to the kept one (page number kept). |
| `lib/categories/sorting-guide.ts` | Every active subcategory outside Creators & Influencers has a home in one of the 13 answers. "photographer" → General Photography first, then the photography children; "videographer"/"video" → Videography & Film; one home each for doula, app, garden, skincare, counseling, taxes. `searchGuide` returns subcategories only, ties go to the general child first. |
| `lib/search/categoryKeywords.ts` | Words for every active subcategory; no word on two categories; the loose single words (`repair`, `studio`, `show`, `play`, `color`, `truck`, `food`, `chicken`, `act`) became phrases. |
| `lib/listings/jsonLd.ts` | Retired slugs out; schema.org types for the new subcategories (`LiquorStore`, `TattooParlor`, `RoofingContractor`, `Locksmith`, …). |
| `lib/listings/type-shortcuts.ts` | Restaurants chip leaves out Wine, Beer & Spirits; Professionals chip leaves out Coworking & Office Space. |
| `app/admin/sponsored/new/page.tsx` | Category picker shows active categories only. |
| `scripts/data/listings-*.json` | 409 rows moved from a group to a subcategory (rule-based `suggestSubcategory`, loose one-word hits dropped, 4 hand fixes); 2 rows off `mental-behavioral-health`. One-off script, not committed. |
| `scripts/seed-launch-listings.ts` | Retired slugs seed onto the kept category; rows still on a group are named in a warning and counted (`On group: N`). |

**Renames (17):** Videography & Film; Accounting & Tax Services; Portrait & Family Photography; Branding & Brand Strategy; Software & App Development; Mental Health, Therapy & Counseling; Childcare & Preschools; After-School & Youth Programs; Art Classes & Workshops; Catering & Bar Service; Natural & Wellness Products; Barber Shops & Men's Grooming; Career & Resume Coaching; General Photography; Beauty Supply & Products; Bridal & Formal Wear; Florists & Balloon Design.

**New subcategories:** Wine, Beer & Spirits; Lash & Brow; Tattoo & Piercing; Dance Studios; Martial Arts & Boxing; Doulas & Midwives; Home Health & Senior Care; Funeral Homes & Memorial Services; Roofing; Pest Control; Locksmith & Security; Coworking & Office Space; News & Media Outlets; Printing & Signage.

**Staging today (read-only):** 18 live listings sit on a retired slug and will move; 84 of 1,077 sit on a group.

**Tests:** `tests/migrations/category-reshape.test.ts` (10, local Postgres 14): the fixture tree, the result equals `seed.sql`, merges incl. a listing with two retired ids, vectors rebuilt, later renames refresh vectors, levels, Cuisine in order, depth guard, re-run is a no-op, `authenticated` cannot run the refresh function. `tests/category-reshape-313.test.ts` (44): seed shape, retired slugs resolve and no app file names one, guide reaches every subcategory, `searchGuide` answers, subcategories only and stable ties, keyword coverage and no word on two categories, corpus names only active slugs (and at most 230 rows on a group), attribute value slugs unique. Updated: `sorting-guide`, `healthcare-routing`, `jsonld`, `ai-onboarding`, `search-evals` fixture.

## Left As Is

- **230 corpus rows stay on a group** (food-dining 82, arts-culture 33, wellness-health 17, beauty-grooming 15, fashion-apparel 14, events-entertainment 14, retail-gifts 13, others 42): their own words gave no clear subcategory. The seed script still seeds them (skipping them would put every city under its M9 threshold) and names each one. The test only lets the number go down.
- The corpus change does not move rows already in a database; seeding is insert-only. Moving live listings off groups is ticket 315.
- A fresh local database has no `levels` on the new rows from `seed.sql` (the seed has no levels column); the migration sets them.
- Discover's sidebar shows no selected chip for an old `?category=<retired>` link; the results are right.
- Cuisine is shown for Food & Dining only by the app (ticket 316); the group itself applies to businesses and vendors.
- Historical docs and older migrations still name the retired slugs.
