# Ticket 441: Place Line and City Choice

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #691 `1c9aa06b`, 2026-12-22; switch off in production
**Depends on:** 440.
**Branch:** main.
**Gates:** GATE-PUBLISH for the Privacy Policy and Cookie Policy wording. No migration.
**Flag:** `FEATURE_DISCOVER_FOR_YOU` (new, added here).
**Decision record:** founder, 2026-12-22, Personalized Discover ([plan](../product/discover-personalized-plan.md)): For You, Then More; City Rows for visitors. Board: https://claude.ai/artifact/AUT17ScizUZJCXctb5QYWa

## Why

Discover knows nothing about where someone is. The rows in 443 need a city, and people need to see which one we are using and change it in one tap.

## Scope

1. **The flag.** Add `discoverForYou` with the default rule. It counts as on only when `discoverRefresh` is on too.
2. **The place line,** under the tabs. "Atlanta · Change" on the left; the whole part is one button. The All Businesses link on the right jumps to the list heading and moves focus there. The interests part comes with 444.
3. **The city sheet.** Our 13 cities as a list, and Use My Location. It opens from Change.
4. **Use My Location.** On a tap, round the point in the browser, find the nearest city within 60 miles and use it. While that page is open, "Near You" and miles can show. Nothing about the point is saved.
5. **When it can't help.** Said no or blocked: explain, and leave the city list open. More than 60 miles from all 13: "You're Outside Our 13 Cities", with See Online Places.
6. **Where the city comes from,** in this order: the city picked on this visit, then a member's home city, then none.
7. **What a pick saves.** One session cookie with the city's slug, for members and visitors. A member with no home city also gets it saved as home, and the sheet says so. A city found by Use My Location is never saved as home. A member who has a home city is told the pick is just for this visit. My Account has no way to change a home city once it is set (found while building), so the sheet doesn't point there.
8. **Policy wording.** One line in the Privacy Policy and one in the Cookie Policy, sent to the founder before the flip.

## Code Facts (main at 3a5d1581)

- `homeCityFor` and `nearestActiveCity` in `lib/account/homePlace.ts` do the city work. `HOME_CITY_MAX_MILES` is 60. `memberHome` in `lib/account/memberReads.ts` is the cached read.
- `saveHomePlace` takes a Census place id, not a city id, so saving a picked city as home needs that city's own row in `us_places`.
- `setHomePlace.ts` revalidates `/account` and `/account/recommended`.
- `useLocate` writes lat, lng and radius to the address, which turns on Near Me as a filter. The sheet needs its own handler. Reuse its failure states and rounding (`roundCoord`).
- `components/entities/CardDistance.tsx` already shows miles on cards when the browser has allowed location before, and never asks. Keep that.
- `lib/account/planNear.ts` and `setPlanNearAction` are the pattern for a small, checked cookie: `httpOnly`, `sameSite: lax`, `secure` in production. Leave out `maxAge` so this one ends with the session.
- City slugs look like `atlanta-ga`. The Discover page already loads every city; show only active ones.

## Build Rules

From the plan: 1–4, 6, 10, 15.

## Done When

- With the flag off, or with only `discoverForYou` on, `/discover` gives the same HTML as main.
- Opening the page never shows a location prompt. A test fails if anything asks on load.
- A bad or unknown slug in the cookie reads as no city.
- Changing the city leaves the All Businesses order and count exactly as they were.
- All three location failures end with a way forward, checked with permission denied, a timeout and a far-away point.
- The sheet works by keyboard: focus goes in, Escape closes it, and focus returns to Change.
- A walk at 320, 390 and 1280 shows no sideways scroll, nothing under 12px and targets of 44px or more.
