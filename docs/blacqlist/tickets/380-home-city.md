# Ticket 380: Home City (H3)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #598 `842af11f` 2026-12-16
**Depends on:** 230 (US places at onboarding), 379 (`FEATURE_ACCOUNT_HOME`).
**Gates:** the City card and the account reads sit behind `FEATURE_ACCOUNT_HOME`. The better onboarding save is not gated: only Recommended reads `profiles.city_id`, and it is behind the same flag. No migration.
**Decision record:** founder, 2026-12-16 (My Account workshop). Plan: `docs/blacqlist/product/account-home-plan.md`, ticket H3.

## Why

This Week Near You (H4) needs the member's city. Onboarding saved the picked place, but set `profiles.city_id` only when the place name matched one of our cities exactly. A member in Decatur or Smyrna had no city. Prod: 13 accounts, 0 with a city.

## What Changes

**1. `lib/account/homePlace.ts`**
- `nearestActiveCity(place, cities)`: the same name and state first, else the nearest active city within 60 miles, else none.
- `saveHomePlace(supabase, userId, geoid)`: saves `home_place_geoid` and `city_id` (none when no city is close, so a member who moves does not keep the old one). An unknown place writes nothing. Moved out of `setOnboardingRole.ts`.
- `homeCityFor(supabase, userId)`: `city_id` when set, else the nearest city to the saved place, worked out on read. Accounts saved before this ticket get a city with no data change.

**2. Where Do You Call Home? card on My Account**
- `components/account/CityAskCard.tsx` reuses the onboarding `CityCombobox` (type a town or Use My Location).
- `setHomePlaceAction` saves through the member's own session (RLS: own profile).
- Shown under the greeting to members (not owners) with no place saved. After saving it says which city the page will follow, or that The BLACQList isn't near them yet.
- H4 moves it into This Week Near You.

**3. Recommended for You** reads the city through `homeCityFor`.

## Tests

- `tests/home-place-380.test.ts`: suburb to city, none past 60 miles, exact name and state first; the save writes the city or none and nothing for an unknown place or failed read; the read uses `city_id`, else the place, writing nothing; fails quiet.
- `tests/onboarding-home-place.test.ts`: updated for the nearest-city rule (a nearby town now gets the city).
