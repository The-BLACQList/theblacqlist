# Ticket 362: Recommended for You Uses Interests and Home City

**Phase:** V1.5 · **Priority:** P2 · **Status:** Merged to `staging/shop`; on main by 379 (behind `FEATURE_ACCOUNT_HOME` there)
**Depends on:** 361 (habits flag). **Gates:** behind `FEATURE_HABITS`. With the flag off, Recommended works as before.
**Decision record:** founder, 2026-12-15: habit scope "Above + Weekly Edit", which includes using the onboarding answers. Habit plan B2.

## Why

Members pick interests at sign-up (`user_metadata.interests`) and a home place (`profiles.city_id` when it is one of our cities). Recommended only used the categories of saved businesses, so a new member with no saves saw "Save Businesses to Get Recommendations" even after telling us what they like.

## Scope

- **Categories:** each picked interest is a top-level category slug. Its id and every category under it join the saved categories (`lib/account/recommend.ts`).
- **Home city first:** up to 36 most-saved matches are read; businesses in the home city come first, each group keeping its most-saved order; the page shows 12.
- **No saves, but interests:** the member gets suggestions instead of the empty state. The subtitle says they come from interests and saves, and "near you first" when there is a home city.
- Saved businesses are still left out.

Out: the public home page stays the same for everyone, so it can stay cached. Personal picks live on My Account → Recommended.

## Tests

`tests/recommend-362.test.ts`: interest slugs expand to their categories; unknown slugs add nothing; the home city goes first in order; no home city keeps the order.
