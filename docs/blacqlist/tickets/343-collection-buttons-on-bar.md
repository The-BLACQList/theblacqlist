# Ticket 343: Professionals and Products & Services on the Discover Bar

**Status:** Merged #491 `916368fb` (10 Dec). Code only, no migration.

## Why

On 9 Dec the founder said: "I do not see in the filters how I would personally filter for professionals or products & services. I want both on the filter bar with Businesses and Creators."

Both filters already existed, but only the home page doors turned them on:

- **Professionals** is the `?type=professional` collection (`lib/listings/type-shortcuts.ts`: Professional Services, Legal & Financial, Healthcare, Technology, without banks and coworking). Since ticket 323 it had no control on Discover; it showed only as a "Professionals ×" chip.
- **Products & Services** is How You Get It set to They Come to You + Online & Shipped (the home door's link). Nothing on the bar named it.

**Founder pick:** "Buttons on the bar": two one-tap buttons on the Businesses tab's Quick Bar. The tabs stay Businesses · Creators · Events. A tab is a kind of page that never overlaps another, and both of these are kinds of Business.

## What Changes

| Where | Change |
|---|---|
| `components/discovery/QuickBar.tsx` | On the Businesses tab the row reads All Filters · **Professionals** · **Products & Services** · Near Me · Open Now · How You Get It ▾. The icons match the home doors (briefcase, shopping bag). Professionals toggles `?type=professional`, and the category row narrows to its four groups, as it did from the door. Products & Services toggles the door's How You Get It values, and How You Get It ▾ shows "2" while it is on. The loading skeleton gets two more pills, so nothing jumps (ticket 272 rule). Creators and Events bars are unchanged. |
| `lib/listings/howYouGetIt.ts` | `PRODUCTS_SERVICES_GROUPS` (`come`, `online`), `isProductsServicesOn` (exactly those two groups, nothing else) and `toggleProductsServices` (from off, the door's values replace any pick, as the door link does; from on, nothing). |
| `components/home/TheAvenues.tsx` | The Products & Services door builds its link from `PRODUCTS_SERVICES_GROUPS`, so the door and the button cannot drift apart. |
| `lib/listings/quickBar.ts`, `ActiveFilterChips.tsx`, both Discover pages | `BAR_COLLECTION_TYPE = 'professional'`. With the button pressed, Businesses shows no "Professionals ×" chip ("Chips Only for Picks", ticket 323). An old `?type=restaurant` or `?type=service_provider` link keeps its chip, so it can still be seen and cleared. |
| `tests/collection-buttons-343.test.ts` (new) | Button state and toggles, door = button, the chip rule, both buttons on Businesses only and before Near Me, skeleton room. |
| `tests/constraint-drift.test.ts` | The door now reads `PRODUCTS_SERVICES_GROUPS`. |
| `docs/blacqlist/tickets/342-…` + index | Status: Merged #490 `2976311d`. |

## Left As Is

- With Visit Them also picked, Products & Services reads off: it is then a different filter, and How You Get It ▾ shows what is picked.
- Creators gets neither button. No Professionals category sits on Creators, so the button would always show 0 there.

## Checks

- `npx tsc --noEmit` clean. ESLint clean on the changed files. Vitest: full suite passes.
- **Preview,** at phone and computer widths: both buttons show on Businesses; each one presses, matches its home door's count, and clears on a second tap; Professionals shows no chip; Creators and Events are unchanged.
- **After merge:** prod `/api/health/flows` 5/5.
