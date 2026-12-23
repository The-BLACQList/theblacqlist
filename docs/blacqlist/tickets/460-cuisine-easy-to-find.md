# 460: Make the Cuisine Filter Easy to Find

**Status:** Merged #701 `c4f941dd`, 2026-12-22
**Priority:** P1 · **Phase:** V1.5 · **Depends on:** 316 (the filter), 313 (the 15 cuisines)

## Why

Founder, 22 Dec: "shouldn't we be able to filter restaurants by cuisine?? I thought we did and shipped this already." It shipped on 3 Dec (316, #460), but it showed only after picking Food & Dining, inside All Filters, as a closed section and the last of the detail groups.

**Founder picks, 22 Dec:** "Button + Top of Filters" and "Now, on Its Own" (no flag, separate from the Discover refresh and Personalized Discover).

## What Changes

| Where | Change |
|---|---|
| `components/discovery/QuickBar.tsx` | The kinds row under Food & Dining starts with **Cuisine ▾**: pick several, count on the button. Also for `?type=restaurant`. Cuisines with no results are left out unless picked or the counts did not load. |
| `components/discovery/FacetSidebar.tsx` | Cuisine sits open right after Category. Same section renderer as the other groups. |
| `lib/listings/attributeScope.ts` | `leadCuisineGroup` (when Cuisine leads) and `attrsForCategory` (moving to another category group drops picked cuisines; clearing the category keeps them). |

- Two cuisines show places with either one (the search already works this way).
- Picked cuisines keep their chips. Some screens have no category rows, so there Cuisine is in Filters only: phones in the new design, the map on phones, and the whole map in the new design (its One Compact Row, 437).
- No migration, no flag, no change to the cuisines, the search or the owner editor.

## Tests

`tests/cuisine-easy-to-find-460.test.ts` (rendered bar and Filters) and `tests/attribute-scope.test.ts` (the two rules).
