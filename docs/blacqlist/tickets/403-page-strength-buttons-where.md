# Ticket 403: Page Strength Counts Buttons and Where to Find Us

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #644 `40ade7e9`
**Depends on:** 374 (the meter), 395 (section tiles), 398 (import meter preview).
**Gates:** none. No migration and no flag.
**Decision record:** founder, 2026-12-18: "I would like the page strength progress bar to include things like buttons and where to find us."

## Founder picks

- **Add A Second Button.**
  - A new item that passes once the page has one extra button.
  - It only shows on plans that allow extras (Starter and up), so a Free page can still reach 100%.
- **Fits How They Operate.** Where to Find Us depends on `listings.location_type`.
- **Drop Hours for Online.** Online Only (`virtual`) and Ships Nationwide (`national`) pages lose the Hours item.

## Scope

- **Meter** (`computePageChecklist`, `lib/ai/checklist.ts`):
  - Takes an optional 8th argument, `PlaceAndButtons`, so older callers see no change.
- **`extra_button`** (label "A Second Button"):
  - Engagement item, weight 6.
  - Passes when at least one extra button is shown within the plan (`shownExtraButtons`).
  - Only on plans where `extraButtonLimit(tier) > 0`.
  - Applies to business and creator pages.
  - Sits right after the Main Button.
- **Where to Find Us** (weight 8, recommended; sits right after Phone or Website):

  | How they operate | Item | Passes when | Jumps to |
  |---|---|---|---|
  | Storefront, Hybrid (or no type) | `where` | street address set and pinned on the map | Contact card (#contact) |
  | Comes to You | `service_area` | service area written | How Customers Find You (#location) |
  | Online Only, Ships Nationwide, Mobile / Pop-Up | `where` | always | — |

  - The Comes to You item only appears where the How Customers Find You card is on screen: edit mode with `FEATURE_ORDER_WHERE_SOLD` on. Nobody is asked for something they can't edit.
  - Creator pages have no Where item.
- **Hours:** dropped for `virtual` and `national`. Kept for Comes to You and Mobile / Pop-Up.
- **Inputs:**
  - `loadFinishData` now reads `location_type` and `service_area_description`, and works out `onMap` (address plus lat/lng).
  - `placeAndButtons()` (`lib/listings/meterFacts.ts`) builds the facts.
  - Three places use it:
    - the editor (`PageFinishView`)
    - the owner Cue (`lib/ai/cue/owner/data.ts`, with the card shown when the flag is on)
    - the import meter (`lib/import/importMeter.ts`), where an imported street address counts as on the map because saving geocodes it
- **Labels** (`FINISH_ITEMS`):
  - "A Second Button" (#main-button)
  - "Where to Find Us" (#contact, or #location for Comes to You)

## Deviations from the plan

- **Two item ids, not one:**
  - `where` covers the address and the always-passed types.
  - `service_area` covers Comes to You.
  - Both read "Where to Find Us". `FINISH_ITEMS` anchors are fixed, so each id needs its own jump target.
- **The meter interface is named `PlaceAndButtons`, not `PageFacts`,** because the owner Cue already has a `PageFacts`.

## Impact

- The meter isn't stored or used for ranking.
- Pages that haven't added a second button or an address will drop a few points. Online pages without hours go up.
- The Home 5-step list (374) is unchanged.

## Tests

`tests/page-strength-buttons-where-403.test.ts` (20 tests):

- **Second button:**
  - Free and no-plan pages have no item.
  - Starter with 0 extras doesn't pass; with 1 it passes.
  - Extras over the plan limit don't count.
  - It sits right after the Main Button.
- **Where:**
  - Storefront and Hybrid pass only when on the map; a page with no type counts as a Storefront.
  - Comes to You passes with an area, and has no item when the card isn't shown.
  - Online, Nationwide and Mobile always pass.
  - It sits right after Phone or Website.
  - Creator pages have no Where item.
  - No facts passed means the meter is unchanged.
- **Hours:** dropped only for virtual and national.
- **Labels, tiles and Next Up:**
  - Labels are in Title Case.
  - Tile sections are right, and the Where to Find Us tile shows a status for Comes to You.
  - Next Up puts the address before the buttons.
- **Import meter:** an imported street address raises the after percent.
- **Wiring:** the editor, Cue and finish data pass the facts.

## Preview walk

On the staging test page, in the editor:

1. The meter shows "A Second Button" and "Where to Find Us". Tapping each jumps to its card.
2. Add a second button and save. The percent rises.
