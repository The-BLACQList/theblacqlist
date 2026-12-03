# Ticket 316: Cuisine Filter

**Status:** Merged #460 (`d4c0396`) 2026-12-03, founder "yes 1, 2, 3". Prod deploy success; `/api/health` 200. Code only, no migration; the filter fills from 315's cuisine tags (300 on 218 prod listings).

## Why

Founder 2026-12-03: Restaurants stays one category. People narrow it with a Cuisine filter, like Dietary, Payment and Amenities. A restaurant can have several cuisines. Cuisine shows for Food & Dining (`food-dining` and its children) only.

Ticket 313's migration (`20261213000000_category_reshape.sql`) creates the `cuisine` attribute group and its 15 values (shared contract, 313–317). This ticket is the code that scopes it. Until 313 is applied, nothing changes on screen.

## How It Is Scoped

`attribute_groups.applies_to` scopes a group by entity type (the creator groups, ticket 132). Every imported listing is `business`, so Cuisine cannot be scoped that way. It is scoped by top-level category in code, in one map:

```ts
// lib/listings/attributeScope.ts
export const GROUP_CATEGORY_SCOPE = { cuisine: ['food-dining'] }
```

A group not in the map shows as before. A Food & Dining child (`restaurants`, `grocery-stores`, the new `wine-beer-spirits`, …) resolves to its parent through the category tree. A `restaurant` entity type also counts, through the Restaurants type shortcut (`TYPE_CATEGORY_SLUGS`).

## What Changed

| Where | Change |
| --- | --- |
| `lib/listings/attributeScope.ts` (new) | The map; `topCategorySlug` (parent as itself, child as its parent, by id or slug); `groupFitsCategory`; `discoverGroups` (sidebar); `listingGroups` (owner editor); `PLAN_FREE_SCOPED_GROUPS = ['cuisine']`. Pure and client-safe. |
| `components/discovery/FacetSidebar.tsx` | Attribute groups go through `discoverGroups`. Cuisine shows when the picked category is Food & Dining or a child of it, when the Type is Restaurants, or when a cuisine is already picked (so it can always be seen and cleared, like Level). With no category it stays hidden. The active-filter chips still get every group, so a picked cuisine keeps its name. Desktop and the phone sheet share the sidebar. |
| `lib/listings/finishData.ts` | Loads the category tree and keeps only the groups that fit the page's category. Cuisine reaches Food & Dining pages only. |
| `components/dashboard/AttributesSection.tsx` | Cuisine is a multi-select fieldset like the others (label from the group name, "Cuisine"). It sits outside the plan's detail limit: never greyed out by it, not in "N of M chosen", and the card says "Cuisine doesn't count toward your plan." |
| `lib/actions/dashboard/updateListingAttributes.ts` | Same save path and RLS as before. Reads the page's `category_id` and the tree; `splitAttributePicks` drops cuisines sent for a page outside Food & Dining. If the tree does not load, it asks for a retry rather than guess and wipe a restaurant's cuisines. |
| `lib/listings/creatorAttributes.ts` | New `countsTowardPlan(slug)`: false for the creator groups and Cuisine. `splitAttributePicks(picks, entityType, topCategorySlug = null)` uses it for the plan count and drops category-scoped groups that don't fit. |
| `lib/listings/hiddenContent.ts`, `lib/listings/entityPage.ts` | After a move to a lower plan, cuisines are never counted or trimmed (same rule as the creator groups). |
| `lib/stripe/planChecks.ts` | Comment only. |

**Listing page:** no change needed. The page already shows every attribute group as chips ("What This Business Offers", and the chapters layout's at-a-glance line), so a tagged restaurant shows a Cuisine row.

**Before 313 is applied:** `loadAttributeGroups` already drops a group with no active values and there is no group to drop, so Discover and the editor look exactly as today: no crash, no empty "Cuisine" header. Staging checked read-only 2026-12-03: 0 `cuisine` groups, 10 Food & Dining children.

## Decisions Made Here

- **Cuisine doesn't count toward the plan's detail limit** (Free is 3). Same rule as the creator niche (ticket 132): it says what the place is, not what it offers. Without it, a Free restaurant naming two cuisines would have one amenity left, and ticket 315's bulk tagging would use up Free pages' limit. Flip it by removing `'cuisine'` from `PLAN_FREE_SCOPED_GROUPS`.
- **No cap on how many cuisines.** The contract says several per listing. A cap (like niche's 3) is one line in `splitAttributePicks` if wanted.
- **Hidden with no category.** Fifteen cuisines on an unfiltered directory would crowd the panel; picking Food & Dining, a Food & Dining child, or Restaurants shows it.

**Tests:** `tests/attribute-scope.test.ts` (22 tests): the map; `topCategorySlug` (parent, child, by id, missing); `groupFitsCategory` (unscoped everywhere, Cuisine for Food & Dining and Restaurants only); `discoverGroups` (hidden with no category, shown under Food & Dining and its children, hidden under Beauty, shown for the Restaurants type, kept while a cuisine is picked, unknown slug, list unchanged when the group is missing); `listingGroups` (restaurant child category, other categories, no category, restaurant type, missing group); saving (several cuisines kept on Food & Dining outside the plan count, Free still saves 3 amenities plus 4 cuisines, dropped elsewhere); `hiddenContent` never counts cuisines; `loadAttributeGroups` with an empty and with a missing Cuisine group. Also run: `creator-attributes`, `downgrade`, `more-filters-count`, `type-shortcuts`, `discover-filter-forwarding`, `photo-albums`, `card-category-chips`, `early-warning-296`, `business-levels`, `discover-jobs-follow-flag`.

## Left As Is

- **Tagging existing restaurants** is ticket 315 (CSV, founder APPLY/SKIP).
- **Search matching cuisine names** ("caribbean" typed in the search box) is ticket 317.
- The group's display order and values are 313's migration.
- A page tagged with cuisines that later moves out of Food & Dining keeps them on its public page until its next details save, which drops them.
- The public search API (`/api/search`) takes cuisine slugs in `attrs` like any other value; it is not scoped.
