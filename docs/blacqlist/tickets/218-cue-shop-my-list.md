# Ticket 218: Cue shops a list, with results grouped by where you buy

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #537 `f3a9ef70` into `staging/shop` 2026-12-12 (not main)
**Depends on:** 169 (Cue chat), 211, 213, 214, 215
**Gates:** no migration. Behind `FEATURE_MARKETPLACE_OPEN` and `FEATURE_AI_ASSISTANT`.
**Amended 2026-11-13 (one cart):**
- **The tools.** `search_products` and `match_list` return seller items from the 221 purchasable view only, so Cue never suggests a sold-out item. `match_list` reads the variant stock.
- **The Ships to you group** reads "{n} shops · one cart, one payment". Each item has **Add to cart**, with the variant picked inline if there's more than one, and the group has **Add these to cart**. This needs 225.
- **The guard.** Cue never says it bought anything, and never adds to the cart itself. The shopper taps. Uses the existing monthly ceiling, kill switch and audit log (138/128).
**Decision record:**
- Founder, 2026-11-07: Cue matches a shopping list to Black-owned options.
- S2 B (2026-11-08), grouped by where you buy.
- Q3 B, no gap logging.
- Q6 A, free with a daily limit. Membership raises it once the $4.99 membership exists.
- The States board: loading, no match, limit reached.

## Why

This is the core job: "here's my list, show me the Black-owned way to buy it."

## Scope

In:
- **Two Cue tools** in `lib/ai/cue/tools.ts`. The server owns both, and they return public fields only.
  - `search_products`:
    - takes words, a department, a how-you-get-it filter, and the shopper's store ids and point;
    - returns up to 8 seller or directory products, each with its how-you-get-it options.
  - `match_list`:
    - takes up to 30 list lines;
    - for each line, returns the best match and up to 2 swaps, each tagged `in_your_stores` (with the store id), `ships`, or `near_you` (a seller with pickup near the point);
    - may return `choices` for a vague line, like "bread" giving Sandwich loaf, Cornbread mix or Rolls, or `none`.
- **The guard.** Cue may only name products and brands a tool returned during that message, the same rule as listing names in 169. Add a test for a made-up brand name.
- **The page** `/marketplace/list`, opened by **Shop my list**:
  - the loading state: "Cue is checking your list, one item at a time." with "{k} of {n} checked", and rows fill in as they stream back;
  - the H1 "Your list, by where you'll buy it", with a summary line like "1 store stop · 2 shops ship to you · 1 nearby · 2 still open", "My stores: {names}", and **Edit list**;
  - groups, in this order:
    - **In your stores:** one block per store, with Directions and "Stock lists come from the brand and can be out of date."; each item has its "Reported by the brand · updated {date}" line, the range, and **Swap**;
    - **Ships to you:** "{n} shops · one cart, one payment", with the subtotal; each item has **Add to cart**, per the 2026-11-13 amendment;
    - **Near you:** the shop, its distance and hours, with "See price in shop";
    - **Still open:** a choice row ("Which kind of bread?" with options and "Skip this one"), or a no-match row: "We don't have this one yet." with "Cue shows items from our listings.", **Suggest a brand** and **Remove from list**.
  - On a phone, the groups stack and each one collapses.
- **No stores picked.** The In your stores group says "Pick your stores to see Black-owned brands on their shelves." with **Pick stores**. The 214 sheet opens once, before the first results.
- **The daily limit** sits in `lib/ai/cue/limits.ts`, as list checks per visitor per day. The default is 10, and the founder can change it.
  - When it's reached: "Cue is at its limit for today. Your list stays here. Try again tomorrow or browse by department."
  - The membership raise is a TODO until the membership ships.
- **Q3, no gap logging.**
  - Unmatched lines are not written anywhere.
  - Check what `ai_generation_requests` keeps. If it stores the prompt text, store a line count for list checks instead.
- **Chat with Cue.** On Shop pages, the Cue chat also gets `search_products`, so "Chat with Cue instead" works for shopping questions.

Out:
- Cue adding to the cart on its own. The shopper always taps.
- A photo of a list.
- Saving the list, which is 219. The signed-out save prompt also comes in 219.

## Checks

- A 5-line fixture list on staging streams 5 rows, and its summary counts add up to 5.
- A line with no match shows the no-match row, and the DB holds no copy of that line afterwards. Check `ai_generation_requests` and any log table.
- The guard drops a reply that names a brand no tool returned. A unit test covers this.
- The 11th list check in a day shows the limit state, and the working list is unchanged.
- The kill switch or ceiling falls back to department browsing, with the list kept.
- Reduced motion: the loading bars stay still. Screen reader: "{k} of {n} checked" is in a polite live region.

## Built (2026-12-12)

No migration. Behind `FEATURE_MARKETPLACE_OPEN` and `FEATURE_AI_ASSISTANT`: with either off, `/marketplace/list` is a 404 and the list check answers `off`.

- **Page** `app/(public)/marketplace/list/page.tsx` (noindex) with `components/marketplace/list/ShopMyList.tsx`. Shop My List on the Shop home card (215) now opens it; `LIST_MATCHING_READY` is true, and the Cue parts still need the AI flag.
  - Loading: "Cue is checking your list, one item at a time.", "{k} of {n} checked" in a polite live region, loading bars `motion-safe` only.
  - Header: the summary line, My Stores: {names}, Edit List. No stores: the 214 sheet opens once before the first check. Check My List Again shows when the stores change after a check.
  - Groups In Your Stores (a block per store, Directions, the stock note, "Reported by the brand · updated {date}", price range, Swap), Ships to You ("{n} shops · one cart, one payment", Add to Cart with an inline variant pick, Add These to Cart, subtotal, View Cart), Near You (shop, distance, hours, "See price in shop"), Still Open. Each group is a `<details>`, so it collapses on phones.
  - Still Open rows: "Which kind of X?" with options and Skip This One; "We have it, just not at your stores or near you yet." with See Where to Buy; no match: "We don't have this one yet." / "Cue shows items from our listings." with Suggest a Brand and Remove from List.
  - Fallbacks keep the list on screen with Browse by Department: `limited` (the ticket's limit text), `off`, `error` (with Try Again).
- **Route** `POST /api/cue/list` streams NDJSON (`start`, one `row` per line, `done`, or one `fallback`). Order: same-site JSON, input (1 to 30 lines, 120 characters, up to 20 store ids), both flags and the kill switch, the daily limit, then for paid calls the monthly ceiling and the visitor share exactly as `/api/cue`.
- **One model call, then our matching.** `lib/ai/cue/listAgent.ts` makes one call forced to `match_list`, which turns each line into up to 4 search phrases and a "vague" flag. The model never sees or names a product. Matching (`lib/ai/cue/shopList.ts`) runs on an in-memory catalog read per check (`lib/ai/cue/shopData.ts`): seller items from the purchasable view with in-stock variants via the cart catalog, listed directory items, approved stockists at active stores. No search index, no migration. The mock provider, a failed call or a bad tool input matches the lines as typed (audit code `raw`).
- **Chat on Shop pages** (`/marketplace…`) also gets `search_products`, with Shop rules in the system prompt: name only returned items, never buy or add to the cart, point to Shop My List. The guard swaps a reply that claims a purchase or names a product or brand no tool returned.
- **Daily limit:** bucket `cue_list`, 10 a day per account when signed in, else per IP. `CUE_LIST_CHECKS_PER_DAY` (1 to 100) changes it. A higher member limit stays a TODO until the membership exists.
- **Nothing on the list is stored.** The audit row (`ai_generation_requests`, agent `assistant`, `prompt_version` `cue-list-218-v1`) holds the model, token counts and an outcome code only, and counts toward the visitor budget. No gap logging (Q3 B), no console calls in the route.

**Decisions and differences from the ticket text:**
- The summary counts items, not store stops, so it always adds up to the lines shown: "1 at your stores · 2 ship to you · 1 nearby · 2 still open".
- A fourth row kind, `not_here`: the item is in the catalog but at no picked store, does not ship and is not near.
- Near You's point is the first picked active store with a location, looked up on the server. No stores, no Near You.
- A one-word line where two or more items fit equally well asks "Which kind of X?", so raw lines (no vague flag) still ask.
- Suggest a Brand from a no-match row asks for a department (the 216 form, department optional now). The list line itself is never sent.
- Chat `search_products` has no picked stores; it uses the chat's shared position for Near You.

**Tests:** `tests/cue-shop-list-218.test.ts` (40): matcher rows, grouping adding up to 5, the guard (Golden Crust swaps, returned names pass, purchase claims), the daily limit, raw fallback, the route's 5 rows, `limited`, `off` for kill switch, flags and ceiling, no list text in the audit writes, copy rules.

