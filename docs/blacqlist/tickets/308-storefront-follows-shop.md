# Ticket 308: Storefront Lines and Owner Shop Pages Follow the Shop Switch

**Status:** Merged #454 (`e97c440`) 2026-12-02, founder "merge #454 and #455" (wording approved with it). Prod deploy success; `/api/health` 200 and `/api/health/flows` 5/5. Code only, no migration, no data change.

## Why

The Shop (the Marketplace) is parked until after launch, so `FEATURE_MARKETPLACE_OPEN` is off and the public Shop shows the opening-soon cover. Everything else still sold or offered it:

- the plan cards: Growth had "A storefront for up to 25 products and services" and Premium had "Unlimited products, services, and events (Growth has 25 and 3)";
- the compare table had a "Storefront products and services" row, and the /pricing subtitle and Growth FAQ named the storefront;
- /for-vendors told owners to move to Growth to sell, whenever Growth was on sale;
- the owner menu and Home showed Products and Services;
- the four product and service actions never checked the switch, so an owner could add "active" items that never show.

Jobs got the same treatment in ticket 289. This follows it.

## What Changed

| Where | Shop closed |
| --- | --- |
| `lib/stripe/plans.ts` | `planFeatures(plan, { jobsOpen, marketplaceOpen })`. Closed, Growth's storefront line drops and Premium's "Unlimited products, services, and events (Growth has 25 and 3)" becomes "Unlimited events (Growth has 3)". New `PlanLineSwitches` type. |
| `lib/stripe/planCompare.ts` | The "Storefront products and services" row drops. |
| Plan cards on /pricing, /for-business and Upgrade | Read the lines through `planFeatures` with both switches. |
| Compare table on /pricing and Upgrade | Takes `marketplaceOpen`. |
| /pricing subtitle and Growth FAQ | Storefront wording only when the Shop is open. |
| /for-vendors | Shows the "Selling isn't open yet" version unless Growth is on sale and the Shop is open. |
| Cue's plan answer (`lib/ai/cue/owner/help.ts`) | Uses the same lines as the cards. |
| Owner menu (`lib/account/shellNav.ts`, `shellData.ts`) | Products and Services hide under What You Offer (new `shop` flag). |
| Business Home Quick Actions | The Products and Services tile hides. |
| `/dashboard/products/*`, `/dashboard/services/*` | Show the Marketplace cover (`lib/features/opening-soon.ts`), the same way `/add-job` shows the Jobs cover. |
| `createProduct`, `createService`, `updateProduct`, `updateService` | Refuse first, before any table is touched: "The Marketplace isn't open yet, so products and services can't be added or changed. Nothing was saved." |

With the Shop open, every line, row, link and action is exactly as before.

## Tests

`tests/storefront-follows-shop.test.ts`:

- no plan line or compare row sells a storefront while closed, with jobs open or closed;
- Growth loses one line, Premium's line is reworded, every other line stays in order;
- open, the lines and the row are exactly as written;
- every page that prints plans, Cue's plan answer and /for-vendors read the switch, and every /pricing sentence that names the storefront is behind it;
- the menu and Quick Actions hide Products and Services while closed and show them while open;
- all six owner Shop addresses are covered;
- each of the four actions refuses without creating a database client while closed, and runs as before while open.

`tests/plan-job-lines.test.ts`, `tests/signed-in-shell.test.ts` and `tests/upgrade-free-month-hold.test.ts` pass the new switch.

## Left As Is

- **No delete or on/off action exists.** Archive is a status on the update action, which now refuses too.
- **Items owners already added** stay in the database. The page Shop section was already behind the switch, so none of them show.
- **Stripe products** are made by `scripts/stripe/setup-products.ts` with a name only ("BLACQList Growth", "BLACQList Premium") and no description. The live Stripe dashboard was not checked; agents can't read it.
- **The `plans` table** `features` column holds keys, not wording. Growth's includes `marketplace_category_spotlight`. No code reads that column.
- **No email** mentions the storefront.
- **Owner text that only shows in rare cases:** the hidden-content notice after a downgrade ("Your plan doesn't include a storefront"), the Home Snapshot note "Taps are calls, website visits, directions and storefront clicks", and the Insights "from your storefront" line, which shows only when there are storefront clicks.
- **The compare group title** stays "Selling" with jobs and the Shop both closed. It still holds Events, Coupons and Deals, Booking Requests, Linked Locations and Community Spend.
- Opening the Shop is still the env switch plus a redeploy. This ticket adds no new switch.
