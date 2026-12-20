# Ticket 416: Members and the Shop on My Account

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 409, 410, 414, main synced into staging/shop.
**Branch:** PR to `staging/shop`, never main.
**Gates:** none. No migration. Behind `marketplaceOpen` / `isShopSelling()` as today.
**Decision record:** founder, 2026-12-19, My Account round 3: C for members, Blend 1 for owners and sellers, habits G0, G1, O1, O2 ([plan](../product/account-refresh-plan.md)). Board: https://claude.ai/artifact/Q1TEJEJaPuz1Rhbdr3W7Df
**Creative:** Blend 1 recheck pending; its build blockers are added here before work starts.

## Scope

1. **On Its Way:** one line at the top when an order has shipped and not been delivered.
   - Product photo, "{Item} Is On Its Way", "Shipped {Day} by {Shop}", and Track (`trackingUrl`).
   - There is no arrival date in the data, so no "Arrives by".
   - Needs a new loader, beside `/account/orders`.
2. **Found This Week for new members:**
   - The Shop's own pick, from the 404 Found This Week choice.
   - Labelled as ours ("Found This Week"), not "for you".
3. **Orders row:** "{n} On Its Way", or None Yet.
4. **Plan Your Saturday:** an Open the Map strip, using the shared product map (406).
5. **Saved Lists row:** reads "Private · {n}".

## Done When

- e2e covers a member with an order shipped and with none.
- New members see Found This Week.
