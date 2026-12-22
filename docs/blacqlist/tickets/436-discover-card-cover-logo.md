# Ticket 436: The New Card: Cover on Top, Logo by the Name

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #684 `e951ee5f` 2026-12-22 (flag off in prod)
**Depends on:** 435.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_DISCOVER_REFRESH`.
**Decision record:** founder, 2026-12-22, Discover and Map Refresh ([plan](../product/discover-map-refresh-plan.md)). Board v4: https://claude.ai/artifact/5Q5jTMoDAYkCyF3FzoP6e3 (version 1797948175-5b15)
**Creative:** no blockers on Blend 1. Their conditions C1–C4 are part of this ticket.

## Why

Almost every card shows the same stand-in picture. A card should show what the business has: its cover, its logo, both, or a short tidy card with neither.

## Scope

1. **Four states.** Cover and logo, cover only, logo only, neither. The logo sits beside the name in every state that has one. Nothing stands in for a missing picture.
2. **Desktop grid.** Short cards stack two high beside a cover card. Cards keep their order; none are moved to fill gaps.
3. **Narrow cards (C1).** Under 330px of card width, the category runs above the logo row and the logo is 44px. Opening times never split.
4. **Cover height (C2).** Never taller than a square, central crop.
5. **Picture text (C3).** The logo has empty alt. The cover uses the owner's description if one is stored, or empty alt.
6. **Descriptions** run to three lines.
7. **One identity tag per card.**
8. **Keep everything else the card does:** Save, Featured and Sponsored badges with Sponsored tracking, category, level, ownership, event date, type pill, partnerships, location, See on Map, distance, and View Page.
9. **The map.** The desktop list beside the map uses the same card and still selects its pin. The phone strip shows the logo, not the cover.

## Code Facts (main at be399efe)

- **Correction to the board:** Discover's card data already carries `logo_path` (`DiscoveryEntity`, filled in `lib/listings/query.ts` and `lib/services/search.ts`). The card just doesn't draw it. No query change is needed there.
- Use `entityLogo()` from `lib/listings/logo.ts`, not the raw path. It shows a logo only on a claimed page.
- The map feed already sends `logoSrc` for claimed pages. It sends `coverSrc` only for Verified and Certified (`app/api/map/listings/route.ts`), while Discover shows any stored cover. Send it by Discover's rule so the two lists match, and check the size of the feed.
- `MapListingCard.tsx` draws initials when there is no photo. That goes.
- `EntityCard` is also used by `EntityRelatedDiscovery`, `AiGuide` and `FreshFinds`. Make the new card its own component, so those three don't change.

## Build Rules

From the plan: 4–9, 10, 13–18.

## Done When

- With the flag off, every touched page gives the same HTML as main.
- All four states match board v4 at 320, 390 and 1280.
- The longest real category and name on staging fit at 320 and in the narrow desktop column.
- A logo or cover appears only where the listing page shows it too.
- The home page and Related cards are unchanged.
- Creative has seen the phone map strip, which they have not checked yet.
- A walk at 320, 390 and 1280 shows no sideways scroll, nothing under 12px and targets of 44px or more.
- Card, Discover, See on Map, map and card-distance tests pass.

## As Built (2026-12-22)

- **One shell, two callers:** `components/entities/CoverLogoCard.tsx` draws the four states. `DiscoverCard` fills it on Discover and Search; `MapGridCard` and `MapStripCard` (`components/map/MapCoverLogoCard.tsx`) fill it on the map. `EntityCard` did not change, so home, Related, Cue's guides, `/events` and the city category pages keep it.
- **Desktop grid:** a cover card takes two rows, and rows fit their content. Equal rows were tried and dropped: one long card made every short card tall and empty.
- **Cover height:** the cover takes the spare height beside two short cards, up to a square. 188px on phones, 130px on cards 300px wide or less.
- **The strip on the phone map:** logo, category, name, then hours or place. "View Page" appears on the picked card only.
- **Map list:** one column, because two columns were too narrow for a logo beside a name.
- **Save on the map (new):** the refreshed map cards have a Save button, as Discover's do. The map feed is one cached file for everyone, so `GET /api/saves/ids` returns the signed-in visitor's saved ids (private, never cached; signed out gives an empty list). `lib/saves/useMapSaves.ts` keeps the marks in step and finishes a Save that sign-in interrupted.
- **Covers in the map feed:** with the flag on, every stored cover is sent. `pinImage()` now checks the level, so no pin on the map changed.
- **Cover text (C3):** no description is stored for covers, so the alt is empty.
