# Ticket 442: The Row Rules

**Phase:** V1.5 · **Priority:** P1 · **Status:** Built, PR open (hold the merge until the Preview is approved)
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

## Staging Count (2026-12-22)

The real composer, run for a member with one interest and no saves in each city. The number is how many places the city has for that interest. "w" means For You widened to online places ("Available Online"). "none" means no For You row.

| City | Places | New | Food | Beauty | Fashion | Wellness | Professional | Creative | Event Services | Technology | Education | Retail | Arts | Agriculture | Home | Healthcare | Books | Legal |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Atlanta | 304 | 18 | 88 | 25 | 16 | 27 | 22 | 1 | 2 | 3 | 18 | 3 | 11 | 11 | 15 | 8 | 7 | 20 |
| Baltimore | 44 | 3 | 22 | 2 w | 3 | 2 w | 0 w | 0 none | 0 none | 0 w | 0 w | 1 w | 4 | 2 w | 2 w | 0 none | 3 | 1 |
| Charlotte | 43 | 8 | 17 | 3 | 3 | 2 | 1 | 0 none | 1 | 0 w | 0 w | 0 w | 2 | 2 | 2 | 6 | 1 | 2 |
| Chicago | 84 | 2 | 29 | 7 | 2 | 4 | 4 | 0 none | 1 | 1 | 1 | 5 | 7 | 3 | 3 | 4 | 3 | 4 |
| Dallas | 43 | 6 | 20 | 2 | 1 | 2 | 0 w | 0 none | 1 | 0 w | 0 w | 0 w | 5 | 2 | 2 w | 4 | 2 | 0 w |
| Detroit | 41 | 3 | 21 | 1 | 2 w | 0 w | 1 w | 0 none | 1 | 0 w | 0 w | 2 w | 4 | 3 | 1 | 2 | 2 w | 1 |
| Houston | 94 | 5 | 32 | 14 | 2 | 6 | 2 | 0 none | 1 | 0 w | 0 w | 4 | 2 | 8 | 2 w | 5 | 3 | 9 |
| Los Angeles | 47 | 5 | 22 | 2 | 2 | 2 w | 0 w | 0 none | 0 none | 0 w | 0 w | 2 | 5 | 3 | 2 w | 2 | 3 | 2 |
| Memphis | 41 | 2 | 22 | 2 | 1 | 4 | 0 w | 0 none | 1 | 0 w | 0 w | 3 | 3 | 1 | 2 w | 0 none | 1 | 1 |
| New Orleans | 54 | 5 | 25 | 0 w | 2 | 2 w | 0 w | 0 none | 1 | 0 w | 1 w | 1 w | 8 | 7 | 3 w | 1 | 2 | 1 w |
| New York | 44 | 8 | 18 | 1 | 2 | 1 | 0 w | 0 none | 1 | 0 w | 0 w | 2 | 5 | 1 | 3 | 5 | 4 | 1 |
| Philadelphia | 40 | 4 | 18 | 2 w | 2 w | 0 w | 0 w | 0 none | 0 none | 0 w | 0 w | 3 | 5 | 2 w | 1 w | 3 | 3 | 1 |
| Washington | 76 | 3 | 39 | 5 | 3 | 6 | 0 w | 0 none | 0 none | 0 w | 1 w | 1 w | 6 | 9 | 1 | 2 | 2 w | 1 |

- **208 city and interest pairs:** 190 get a For You row. 60 of those widen to online places. 18 get none.
- **No For You:** Creative & Media in every city but Atlanta (12); Event Services in Baltimore, Los Angeles, Philadelphia and Washington, DC; Healthcare in Baltimore and Memphis. Staging has no online places in those three groups. These members still see In {City}, and New in {City} where it has 3 or more.
- **A number under 3 with no "w"** was filled by places added in the last 30 days, marked "Just Added".
- **Dropped rows:** New in {City} drops out in Chicago and Memphis (2 new places each). Every other city shows both rows to a visitor.
- Staging and the live site hold different places, so 447 repeats this on live counts, with an OK first.
