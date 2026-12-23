# Ticket 452: The Shop, Remove the Old Signed-In Look

**Phase:** V1.5 · **Priority:** P2 · **Status:** Merged #709 (`82d7b096`) 2026-12-22 to staging/shop
**Depends on:** 450 (old pages and flag removed), 451 (classes folded in).
**Branch:** staging/shop. Merge with a merge commit, never a squash.
**Gates:** none. No migration. The Shop stays closed on the live site.
**Decision record:** founder, 2026-12-22: "pass, remove the old look code".

## Why

450 and 451 leave one signed-in look on main. The Shop's own signed-in pages (seller, shopper and admin) still carried both looks and the switch between them.

## What Was Done

- 451 is merged in, which brings 450 with it.
- The Shop's old pages, choosers and `lookNew` props are gone, with the parts only they used: `AllowanceNotice`, `LookNew`, `empty-state` and `cta-button-group`.
- The Shop's `look-new:` classes are folded in. The new class replaces the old one it overrode.
- `data-shop-look` is gone.

## Pieces Shoppers Also See

Three shared pieces also appear on public Shop pages. They keep their public look by default, and signed-in pages ask for the new one:

| Piece | Signed-in pages pass |
|---|---|
| `OptionalTag` in `components/forms/Field.tsx` | `surface="kit"` |
| `components/marketplace/orders/DoneNotice.tsx` | `surface="kit"` |
| `components/marketplace/saves/SaveItemButton.tsx` | `surface="kit"` |

`tests/shop-kit-surface-452.test.ts` holds this in place.

## Small Differences, on Purpose

Shop admin tables and empty boxes (Marketplace, Review, Cases, Orders, Stockists, Brand Directory, Claims) now use the same padding, header grey, row hover and header spacing as the rest of admin.

Status pills in those tables (Listed, Showing, Approved, Declined) are now semibold, and the back link turns charcoal on hover, as in the rest of admin.

## Done When

- No `signedInRefresh`, `look-new`, `lookNew` or `data-shop-look` in `app`, `components` or `lib`.
- The same pages, with the same staging data, match before and after at 390, 1024 and 1440, apart from the list above. Public Shop pages match exactly.
- CI is green and the founder says OK.
