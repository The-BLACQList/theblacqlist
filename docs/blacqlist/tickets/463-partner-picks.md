# Ticket 463: Partner Picks

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 462.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** adds `FEATURE_GROW_NETWORK` (`growNetwork` in `lib/env.ts`). On in Preview, off in Production.
**Decision record:** founder, 2026-12-22, Grow Your Network ([plan](../product/grow-your-network-plan.md)): B, Need Tabs, plus picks 2–6. Board: https://claude.ai/artifact/WZCBCZLpcCUCbuCCpVb8xP

## Why

Who gets picked and why is the whole feature. It should be plain code with tests before anyone draws it.

## Scope

1. **The flag**, with the usual default rule.
2. **One pure module, `lib/account/partners.ts`.** It takes the owner's page (subcategory, city, roles, location type) and the candidate places, and returns up to four tabs in order: Supplies, Business Help, Places to Sell, Partners Nearby. Each tab has up to 6 places, and each place has its why and where. No database calls in it.
3. **The plan's ten pick rules,** each with at least one test.
4. **The reads,** in `lib/account/partnersData.ts`: published places in the owner's city, plus places that ship nationwide or work online for the kinds that allow them. Each read fails quietly to nothing. Cached per page view.
5. **An owner with several pages** gets picks for the page they open My Account on (the one the cover card shows).
6. **Open to Partnerships** breaks ties in Partners Nearby (plan call 7).
7. **A staging count.** For each city: how many owners get each tab, and how many get no section. Put the table in this ticket.

## Code Facts (main at 08fd0d30)

- `lib/account/picks.ts` (`composePicks`, `weekOrder`) has a stable weekly shuffle. Reuse the shuffle for pick rule 10.
- `lib/account/picksData.ts` has the member reads. Its patterns (published, not held, no jobs or events) apply here.
- `loadListingsByIds` in `lib/listings/query.ts` keeps the order given, drops unpublished and held places, and adds the saved state.
- Brand doubles: the board matched "Studio Yogi" and "Studio Yogi Chicago" by name stem. Keep that test.
- `listings.open_to_partnerships` is a public, opt-in switch (ticket 134). 1 of 3 claimed places has it on.

## Build Rules

From the plan: the pick rules, 1, 2.

## Done When

- Every pick rule has a test, including: one place is no tab, no tabs is no section, the owner's own pages never show, a rival never shows in Partners Nearby, and a service-only owner gets no Places to Sell.
- A test proves that plan, Featured and Sponsored don't change the picks or the order.
- The same owner in the same week gets the same picks.
- The staging table is in this ticket.
- No page changes.
