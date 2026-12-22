# Ticket 442: The Row Rules

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 441.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_DISCOVER_FOR_YOU`.
**Decision record:** founder, 2026-12-22, Personalized Discover ([plan](../product/discover-personalized-plan.md)): For You, Then More; City Rows for visitors. Board: https://claude.ai/artifact/AUT17ScizUZJCXctb5QYWa

## Why

Which rows show, and why each place is in them, is the whole feature. It should be plain code with tests before anyone draws it.

## Scope

1. **One pure module** that takes a person's city, interests, saves and the candidate places, and returns the rows in order. Each row has a kind, a heading, a See All link and places with reasons. No database calls in it.
2. **The plan's ten row rules,** each with at least one test.
3. **The mix in For You.** Take turns across what we know: like a place they saved, then each interest, then new in their city. Their city's places first, then online ones. No more than half the row from one reason while others still have places.
4. **More Like {place}.** The newest save whose category gives 3 or more places. Same subcategory first, then the group above it, their city first.
5. **The reads.** Published places only, no jobs or events, nothing on hold. Each read fails quietly to nothing.
6. **A staging count.** For each city and each interest: how many rows widen, and how many drop out. Put the table in this ticket.

## Code Facts (main at 3a5d1581)

- `composePicks` in `lib/account/picks.ts` has the reasons (`reasonText`) and a stable weekly shuffle (`weekOrder`). Its limits are for five weekly picks, so write a new composer and share the words and the shuffle.
- `reasonText` gives "Because You Saved {X}", "You Like {Interest}" and "New in {City}". Use the first two. In For You, a new place says "Just Added", so it doesn't repeat the New in {City} heading, and an online place that fills a thin row says "Available Online".
- `lib/account/picksData.ts` has the candidate reads. Its category read is the 60 most saved nationwide, which leaves out most of a city, so read the person's city and online places separately.
- `readFresh` uses the account's own window. This needs 30 days on `published_at`.
- `memberSavedIds`, `memberInterestCategories` and `memberHome` are cached per page view.
- `readSavedInterests` returns only 4 unless you pass a limit. Pass the full length.
- `loadListingsByIds` in `lib/listings/query.ts` keeps the order given, drops unpublished and held places, and adds the saved state. The page uses it to load the cards.

## Build Rules

From the plan: the row rules, 5, 9.

## Done When

- Every row rule has a test, including: 2 places is no row, a saved place never shows, a place never shows twice, and no interests with no saves means no For You.
- A test proves that plan, Featured and Sponsored don't change who is in a row or the order.
- The same person on the same day gets the same rows.
- The staging table is in this ticket, with any city and interest that ends up with no For You named.
- No page changes.
