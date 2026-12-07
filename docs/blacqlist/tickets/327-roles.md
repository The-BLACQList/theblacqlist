# Ticket 327: Role: Growers, Makers, Suppliers

**Status:** Merged #475 `3362b937` 2026-12-06. Migration `20261219010000_maker_roles.sql` live on staging and prod 2026-12-06, on the founder's "run the prod migrations": Bath & Body defaults to Maker, the 7 pages are Maker (prod Makers 0 → 7, Growers 50).

## Why

On 2026-12-06 the founder asked: "Let's also get clear on how we label/ categorize growers & raw goods, makers, suppliers, and local businesses. I don't want any confusion here".

**Founder picks (2026-12-06):**

- **The filter name:** "Role", everywhere. "Level" sat beside "Trust Level" and read like a rank.
- **The fourth role:** "Shop or Service", unsaid. Owners pick it; shoppers filter by Growers & Raw Goods, Makers and Suppliers only. "Local" means nearby only.
- **Makers:** "Fix 7 + Bath & Body". Prod had 0 Makers. Of the 11 pages checked, 7 make what they sell and become Maker. Bath & Body's default role becomes Maker.

## The Words

| Word | What it means | Where people see it |
|---|---|---|
| Business | Anyone you buy from, hire or visit | The Businesses tab |
| Creator | A person whose work or talent you hire or follow | The Creators tab (not a role) |
| Grower | Grows, raises or harvests the raw goods | Filter "Growers & Raw Goods", pill "Grower" |
| Maker | Makes the product you buy | Filter "Makers", pill "Maker" |
| Supplier | Sells to other businesses | Filter "Suppliers", pill "Supplier" |
| Shop or Service (`local`) | Sells straight to shoppers: a shop, restaurant, salon or service. Online shops count. The default. | The owner's role question only. No pill, no shopper filter. |
| Local | Nearby | Distance and Near Me only, never a role |
| Vendor | Sells in The BLACQList Shop (parked) | Never a role |

The keys, the columns and `?level=` URLs are unchanged. Only the words people read change.

## What Changed

| Where | Change |
|---|---|
| `lib/listings/levels.ts` | Grower plural "Growers & Raw Goods". `local` reads "Shop or Service" / "Shops & Services", with the new description and empty noun "shops and services"; still no pill. New `SHOPPER_LEVELS` (grower, maker, supplier) and `roleFilterRows()`. Header comment states the words. |
| `components/discovery/FacetSidebar.tsx` | The All Filters section is "Role" ("Filter by role"). Three rows. A Shop or Service row shows only while an old `?level=local` link has it selected, so it can be taken off. |
| `components/discovery/ActiveFilterChips.tsx` | No code change. An old `?level=local` chip reads "Shops & Services" (from the plural). |
| `components/discovery/DiscoveryGrid.tsx` | No code change. An empty `?level=local` reads "No shops and services listed yet". |
| `components/dashboard/LevelSection.tsx` | "Shoppers can filter by grower, maker or supplier." The role cards read Shop or Service from `LEVEL_META`. |
| `app/add-business/…/RoleStep.tsx` | No code change. The "What's your main role?" card reads "Shop or Service" with the new line. |
| `components/entity-page/templates/TemplateHero.tsx` | "Also:" drops `local` by its key, not by the old "Local Business" label, so a renamed label can never slip through. |
| The Collective (`SiloPanels`, `SiloExperience`) | The legend says "Shop or Service" (from `LEVEL_META`). The colour toggle says "Color by role", the legend title "Show roles", the status "Dots colored by role." The floors keep their own short names ("Shops"). |
| `supabase/migrations/20261219010000_maker_roles.sql` (new) | Bath & Body defaults to maker; the 7 pages become Maker. Header has the DOWN plan. |
| `docs/blacqlist/product/business-levels-2026-10.md` | New "Renamed 6 Dec 2026 (ticket 327)" section with the words table. |

**Left alone on purpose:** the AI prompts ("a directory of local businesses"), The Collective's "a local business" share line, and For Sponsors' "Local businesses and organizations". There "local" means nearby.

## The Migration

- **File:** `supabase/migrations/20261219010000_maker_roles.sql`.
- **Effect:** `categories.default_level = 'maker'` for `bath-body` (only where maker is allowed). `listings.primary_level = 'maker'` for 7 slugs: `bubble-bistro`, `hanahana-beauty-chi`, `papa-rozier-farms`, `black-luxe-candle-co-chi`, `guillory-candle-co-hou`, `mount-airy-candle-co`, `simply-scents-candle-co-hou`. Only rows that are unclaimed (`owner_user_id IS NULL`), still `local`, not deleted, and without maker as an extra.
- **Read-only check, staging and prod, 2026-12-06:** all 7 are published, unclaimed, live, `local`, with no extras. Bath & Body (3 of them) and Candles & Home Fragrance (4) both allow maker, supplier and local. Bath & Body defaults to local. Expected on each database: 1 category row, 7 listing rows.
- **Triggers and CHECKs:** checked against the migrations. `categories_allowed_levels_check` (default must be allowed) and `listings_extra_levels_check` (main role can't repeat as an extra) are guarded in the WHERE. The owner, peak-tier and standing guards pass system writers, so the UPDATE runs without an auth context. The subcategory guard fires only on status or category. The ticket 245 audit trigger is on `admin_audit_log`, not listings.
- **Re-runnable:** a second run changes nothing.
- **Tested:** on local Homebrew Postgres 14 with `tests/migrations/maker-roles.test.ts` (4/4).
- **Not applied** to staging or prod. Apply as GATE-DATA: staging first, then prod.
- **DOWN:** in the file's header. It sets the 7 back to `local` (unclaimed, still maker) and Bath & Body back to local.
- **Search and Cue:** `primary_level` is not in the search vector or the embeddings, so nothing needs re-embedding.

## Who It Changes in Prod

- **7 pages** get the Maker pill and show under Makers. Before this, Makers showed 0.
- **Every page** with the `local` role: no visible change (it was already unsaid).
- **Owners** see "Shop or Service" in the role question and the editor.

## Tests

- **`tests/business-levels.test.ts`:** the new words, `SHOPPER_LEVELS`, `roleFilterRows` (three rows, plus Shop or Service only when selected), the Role section in All Filters, the hero's key-based "Also:" filter, the editor line, and The Collective's legend and toggle.
- **`tests/migrations/maker-roles.test.ts` (4):** local Postgres only. The 7 move and nothing else does; owned, deleted and maker-extra rows are left alone; Bath & Body stays local where maker isn't allowed; re-run is a no-op and the DOWN plan restores every row.
- **`e2e/business-levels.spec.ts`:** updated to "Filter by role", the three rows, and a removable "Shops & Services" chip for an old link.
- **Run 6 Dec 2026:** `npx vitest run` 393 files / 7317 tests passed (migration tests on, local Postgres 14, UTF8, `service_role` with BYPASSRLS); `npx tsc --noEmit -p .` exit 0; `pnpm lint` 0 errors, 2 old warnings. The e2e spec is not in CI and was not run.

## Left As Is

- **`e2e/business-levels.spec.ts` isn't in CI's scoped list** and wasn't run here. Since ticket 323 the Role section sits inside All Filters, so the spec may need to open the sheet first (the same drift as `e2e/discover-filters.spec.ts`).
- **Code names stay "level"** (`BUSINESS_LEVELS`, `LevelSection`, `?level=`). Only the words people read changed.
- **Other Bath & Body pages** keep their current role. The new default fills only new pages.
- **The October spec's body** keeps the old words; the new section at the top wins.
