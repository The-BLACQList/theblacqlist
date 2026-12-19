# Ticket 404: Shop Home, Paste Your List and Found This Week

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 215 (Shop home), 218 (Shop My List), 3a/3d (one product card, Save Products).
**Branch:** PR to `staging/shop`, never main.
**Gates:** none. No migration. Behind `FEATURE_MARKETPLACE_OPEN` like the rest of the Shop home.
**Decision record:** founder, 2026-12-18, round 8b "B, Mapped" ([workshop doc](../design/marketplace-workshop-2026-11.md#rounds-3-to-8)). Board: https://claude.ai/artifact/CVnDdtcaJBLSkHB4FJ8SBk

## Why

Round 8 complaints: flat, too few big photos, the list box before any products, thin. The pick keeps the list near the top but makes it compact, and puts big owner photos right under it.

## Scope

New order of `app/(public)/marketplace/(index)/page.tsx`:

1. **Paste Your List.** `ShopListCard` slims to one compact card: the heading "Paste Your List.", the list box, the amber **Shop My List** button with the Cue mark, and the AI note. No Try chips: today's `QUICK_STARTS` come off the card, because with the current catalog they find almost nothing (board v4). Your Lists · {N} and Chat With Cue Instead move to one line under it. With `aiAssistant` off it stays the working list alone, as today.
2. **Found This Week.** A carousel of owner cards: a big shop photo (banner, else the best product photo), a `#08080A` scrim under the words, shop name, city, one line from About This Shop, and **Visit Shop**. Swipe on phones, arrows on desktop; no autoplay.
   - **Desktop:** the carousel takes 8 of 12 columns. Beside it, a priced side list of 3 rows from the featured department (photo, name, shop, price, Ships By).
   - **Which shops:** selling shops with a banner or at least 3 product photos, rotated every Thursday (US Eastern) by a stable order, up to 6. No new table. Fewer than 2 such shops: the carousel hides and the side list goes full width.
3. **Keep Shopping**, signed in only: Saved Items (3d `product_saves`) and items from past orders, newest first, up to one row. Nothing new is tracked; there is no recently viewed log.
4. **Rails:** the featured department row, New in the Shop, Shops to Know, At Stores Near You, using `ShopItemCard` and `ShopTileCard` as today.
5. **Find It Near You:** ticket 405 fills this slot.
6. **Makers by City** stays last.

Removed: the dark text-only featured band and the 8 icon tiles (departments stay in the header bar and sticky filters).

**No Photo Yet card:** any product card without a photo shows a sand card with the product's first letter and "No Photo Yet", never a grey box. Lives in `ShopItemCard`.

## Copy

New strings in `components/marketplace/home/copy.ts`: "Paste Your List.", "Found This Week", "Visit Shop", "Keep Shopping", "No Photo Yet". Title Case; "The BLACQList"; gold only on dark, amber for links and buttons on light.

## Acceptance

- Phone 390: the first price shows above 844px with the staging catalog. Desktop 1440: the first price shows above 900px.
- Carousel: keyboard reachable, arrows labelled, reduced motion means no slide animation.
- Contrast: text over photos is 4.5:1 or better on the scrim.
- Thin-catalog view checked: 3 selling shops today.
- 390px and 1440px screenshots, signed in and out, attached to the PR.
