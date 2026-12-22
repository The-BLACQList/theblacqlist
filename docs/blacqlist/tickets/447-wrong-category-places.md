# Ticket 447: Places in the Wrong Category

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** none. Do it before the flip.
**Branch:** main.
**Gates:** GATE-DATA for the production read and for each production change.
**Flag:** none.
**Decision record:** founder, 2026-12-22, Personalized Discover ([plan](../product/discover-personalized-plan.md)): For You, Then More; City Rows for visitors. Board: https://claude.ai/artifact/AUT17ScizUZJCXctb5QYWa

## Why

A reason is only as good as the category behind it. "Because you saved a bookstore" over a record store looks broken.

## Scope

1. **Known on staging.** Crates ATL, JB's Record Lounge and Moods Music Atlanta are record stores filed under Bookstores. 44th & 3rd Bookseller has two listings.
2. **Check production** for the same places, then run the re-filing audit over every live listing. Read only, after an OK.
3. **One sheet for the founder:** place, where it is, where it should be, and why. Only clear cases are pre-ticked.
4. **Make the approved changes,** with the old values saved first so they can be put back.
5. **Double listings.** Name which one to keep. Move saves and links before hiding the other, and redirect its address.

## Code Facts (main at 3a5d1581)

- `lib/listings/refileAudit.ts`, `lib/listings/refilePlan.ts` and `scripts/ops/suggest-subcategories.ts` already do the audit and the sheet (ticket 315). `scripts/ops/sql/refile-export.sql` is the read.
- A category's address can change when it is renamed, but moving a place doesn't change the place's own address.

## Done When

- The four known cases are right on staging and production.
- The founder's sheet has an answer on every row, and only approved rows changed.
- The saved old values can undo every change.
- More Like For Keeps Books shows only places that sell books.
