# Ticket 409: Members, C's Content

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 408, 385–389.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_ACCOUNT_REFRESH`.
**Decision record:** founder, 2026-12-19, My Account round 3: C for members, Blend 1 for owners and sellers, habits G0, G1, O1, O2 ([plan](../product/account-refresh-plan.md)). Board: https://claude.ai/artifact/Q1TEJEJaPuz1Rhbdr3W7Df
**Creative:** Blend 1 recheck pending; its build blockers are added here before work starts.

## Scope

With `accountRefresh` on, active members get this order, built on `ForYouHome` and the round 2 reads (picks 385, Your Places 388, Pick Up 389):

1. **Greeting:** light, with one line from their data (e.g. "3 New From Your Places · Picks Refresh Thursday.").
2. **Found for You:** pick 1 as a large hero, with the reason as the headline at 22px, Save and View Page. It is type-led when there's no photo (408).
   - **Desktop:** Your Places, Updated sits beside it as a stack (up to 3 rows, then "That's everything new.").
   - **Phone:** Your Places, Updated is a row with an end card.
3. **More Finds:** picks 2–5 as 4 cards, each with a reason line and one fact (distance, or Ships to {City}).
   - Header: "New on Thursdays. Next on {Date}." (G0).
   - Footer: "That's everything new this week."
4. **Pick Up Where You Left Off:** squares, 3 on phone and 6 on desktop.
5. **This Week Near You.**
6. **Your Account rows:** Saved Places, Saved Lists (Private), Reviews, Receipts, Settings. These replace the tiles.

## Rules

- **Never "0 New":** with no news, Your Places falls back to This Week Near You.
- **Photos:** each photo shows once per page (R06). With no photo, a find uses a map or fact card, never twice in a row.
- **Pages ending in slots:** 413 (G1) and 414 (Plan Your Saturday) fill their slots later.

## Done When

- e2e covers the order and a member with no saves.
- With the flag off, the round 2 page is unchanged.

## Creative Notes (v2 review, 12-19)

Source: Creative review notes, `creative-studio/projects/blacqlist-my-account/reviews/2026-12-19-r3-v2-notes-for-software.md` (12-19). Folded in as build requirements; DR-012/013/014 stay PROPOSED until Creative confirms.

- **E1:** fact cards print each place's own city, never a fixed city (the board showed East Point as "Atlanta").
- **E2:** the bookmark never covers the fact label, and fact cards size to their content (the hours card was cut by 8px).
- **E3:** with no photos, no grey icon tiles. Use `TypeLedFind` cards or a plain list.
