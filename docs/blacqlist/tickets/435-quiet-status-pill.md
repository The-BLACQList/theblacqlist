# Ticket 435: One Quiet Status Pill

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 434.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_DISCOVER_REFRESH`.
**Decision record:** founder, 2026-12-22, Discover and Map Refresh ([plan](../product/discover-map-refresh-plan.md)). Board v4: https://claude.ai/artifact/5Q5jTMoDAYkCyF3FzoP6e3 (version 1797948175-5b15)
**Creative:** pick 4A matches the fix Brand Studio asked for; 13px is right.

## Why

Claimed shows blue, Verified yellow and Certified gold, and members see "Unclaimed", which reads like a warning. Claimed also shows green on signed-in pages.

## Scope

1. **The pill.** Claimed and Verified are a #ECEBEF pill with Ink text at 13px and an amber icon. Certified is the one dark pill.
2. **No owner, no mark.** Public pages stop showing "Unclaimed". The way to claim a page stays where it is.
3. **Where.** The Discover card, the map list, the map preview and the listing page.
4. **Signed-in pages.** Claimed uses the same pill instead of green, on pages owners and members see.
5. **Where "Unclaimed" stays.** Admin, because staff need it to work the queue, and the two pages that explain the levels: `/about/trust` and the list of levels on `/for-business`.

## Code Facts (main at be399efe)

- `TIER_CONFIG` in `components/ui/status-badge.tsx` drives most of them. It is used by many admin pages, `CollectionBusinessCard`, `EntityCard`, `TemplateHero` and `ReceiptStatusBadge`, so add the new look as an option instead of changing the default.
- The map list draws its own mark: `TierMark` and `TIER_LABEL` in `components/map/MapListingCard.tsx`.
- Signed-in pages use `StatusPill` from the signed-in kit. Check with the Signed-In Refresh work before editing it.

## Build Rules

From the plan: 4–7, 9, 17.

## Done When

- With the flag off, every touched page gives the same HTML as main.
- The same business shows the same mark in all four public places.
- No card, map preview or listing page shows "Unclaimed" as a mark. Admin, `/about/trust` and `/for-business` still name it.
- The pill meets 4.5:1 for text and 3:1 for the icon.
- A walk at 320, 390 and 1280 shows no sideways scroll, nothing under 12px and targets of 44px or more.
