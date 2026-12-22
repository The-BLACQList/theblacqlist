# Ticket 410: New Members, C's First Visit

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 408, 409, 380.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_ACCOUNT_REFRESH`.
**Decision record:** founder, 2026-12-19, My Account round 3: C for members, Blend 1 for owners and sellers, habits G0, G1, O1, O2 ([plan](../product/account-refresh-plan.md)). Board: https://claude.ai/artifact/Q1TEJEJaPuz1Rhbdr3W7Df
**Creative:** Blend 1 recheck pending; its build blockers are added here before work starts.

## Scope

With `accountRefresh` on, a member with no home city and no saves sees:

1. **Greeting:** "Welcome, {Name}." and "Let's find your places."
2. **One setup card, city first:** Where Do You Call Home? (380). Interests come after the city.
3. **A Few Places to Start:** 4 published pages that ship anywhere (by how they operate, as in 403).
   - Sub line: "They ship anywhere. Places near you arrive with your city."
   - **Never name a city or neighborhood** (R04/R05).
4. **Your Account rows,** reading None Yet where empty.

Found This Week (the Shop's own pick) comes in 416 on `staging/shop`.

## Done When

- e2e covers a fresh sign-up with no city name anywhere on the page.
- Once a city is saved, the page becomes 409.

## Creative Notes (v2 review, 12-19)

Source: Creative review notes, `creative-studio/projects/blacqlist-my-account/reviews/2026-12-19-r3-v2-notes-for-software.md` (12-19). Folded in as build requirements; DR-012/013/014 stay PROPOSED until Creative confirms.

- **E3:** a new member with few photos never sees grey icon tiles. Use `TypeLedFind` cards or a plain list.
- **E1:** any fact card uses the place's own city.
