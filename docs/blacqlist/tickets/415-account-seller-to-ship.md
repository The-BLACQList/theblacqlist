# Ticket 415: Sellers on My Account, To Ship and the Week

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 412, main synced into staging/shop.
**Branch:** PR to `staging/shop`, never main.
**Gates:** none. No migration. Shows only when `sellingOpen()`.
**Decision record:** founder, 2026-12-19, My Account round 3: C for members, Blend 1 for owners and sellers, habits G0, G1, O1, O2 ([plan](../product/account-refresh-plan.md)). Board: https://claude.ai/artifact/Q1TEJEJaPuz1Rhbdr3W7Df
**Creative:** Blend 1 recheck pending; its build blockers are added here before work starts.

## Scope

On the Blend 1 owner page (412), for owners with seller tools:

1. **To Ship, first, the page's one dark card:**
   - "To Ship · By {Soonest Ship-By}" and "{n} Orders to Ship".
   - Each order line has the product photo (`order_items.image_path`, else a No Photo tile), title, price, where it's going, and Mark Shipped (existing action).
   - Needs a new read next to `countOrdersToShip` (`lib/marketplace/orders/toShip.ts`).
2. **This Week vs Last for sellers:**
   - Sales This Week ($ and orders): `salesThisWeek` plus a new read of the 7 days before.
   - Page Views.
   - Next Payout (`payoutState`).
3. **Finish Shop Setup:** a row in Then, When You Have Time, while setup is unfinished.
4. **Greeting line:** "{n} orders to ship."

No $0 counters. With no orders to ship, the card isn't there.

## Done When

- e2e covers a seller with 2 orders to ship and with none.
- Owners who don't sell are unchanged.

## Creative Notes (v2 review, 12-19)

Source: Creative review notes, `creative-studio/projects/blacqlist-my-account/reviews/2026-12-19-r3-v2-notes-for-software.md` (12-19). Folded in as build requirements; DR-012/013/014 stay PROPOSED until Creative confirms.

- **C1:** "No Photo" tiles fit their box on desktop (no overflow).
- **C2:** on phone, the seller's Reply sits on the first screen.
- **D1:** Next Payout sits outside the week-vs-last strip.
