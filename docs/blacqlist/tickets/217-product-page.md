# Ticket 217: The product page, the shop is the first row

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #536 `c190807a` into `staging/shop` 2026-12-12 (not main)
**Depends on:** 211, 213, 214, 215 (for the working list); for seller items 221 (variants, stock, purchasable view) and 225 (cart)
**Gates:** no migration. Behind `FEATURE_MARKETPLACE_OPEN`. Outbound links keep the existing CTA click count and add no affiliate parameters (Q7 A).
**Decision record:**
- **Amended 2026-11-13 (one cart):** seller items get a real buy box and no outbound Buy. See "Amendment" below, which overrides the seller-item parts of Scope. The round 3 board R3-1 sets the buy box layout.
- S3 E (founder, 2026-11-08), picked over C and D in round 2.
- Q2 B, price ranges on directory items.
- The States board, stockist out of date.

## Amendment, 2026-11-13: one cart

This overrides the seller-item parts of Scope and Checks below. The directory-item parts stand.

- **The seller item is only shown when it's purchasable,** per the 221 view: active, approved, in stock or unlimited, a seller with payouts on, Growth or above, and `FEATURE_CART` plus `FEATURE_MARKETPLACE_OPEN` on.
- **The buy box,** as drawn on round 3 board R3-1. Its contents:
  - the price, with tabular figures;
  - the variant pickers, which come from `product_variants`. A sold-out variant is disabled, and the label reads "Sold out";
  - a quantity stepper, capped at the stock on hand for tracked variants;
  - **Add to cart**, which uses 225 and shows a toast with View cart;
  - **Buy now**, which adds the item and goes to checkout;
  - "Sold and shipped by {shop}", "Ships in {n} to {m} business days" from the shop's shipping profile, and the shipping price or "Free shipping over {x}";
  - "Returns: {policy}", linking to the shop's policy;
  - for a digital item: "Digital download · {format}", and no shipping line.
- **There's no outbound Buy and no `external_purchase_url` for products.** The old "Future · Add to cart" flag is gone. "Meet the maker" still links to the business page.
- **Where to buy** stays for directory items. For a seller item it shows the seller's other ways to get the item, such as Near you pickup, if the seller offers it. The Online tab lists no third-party sites for seller items.
- **Photos.** The gallery uses `product_images` from 222. A physical item never shows an image that failed provenance.
- **"Report this listing"** sits under the buy box. Its reasons:
  - Photo looks AI-made
  - Not as pictured
  - Prohibited item
  - Counterfeit or IP
  - Suspicious seller

  It writes a `moderation_queue` row, per 223. This is also the INFORM report link.
- **The INFORM seller block** shows the seller's name, address and contact once they pass $20k in 12 months, per 224.
- **Sold out or no longer purchasable.** The page returns 200 with `noindex`, "This item is no longer available", and "More from {shop}" showing up to 6 purchasable items. It never returns a 404, so shared links keep working. Restocking brings the full page back.

**Amended checks:**
- A seller item with every variant at 0 shows the no-longer-available page with `noindex`, and isn't in the sitemap.
- Add to cart with a quantity above stock is capped, and the box shows "{n} left".
- No product page contains an outbound purchase link for a seller item.

## Why

One template serves both seller items and directory items. Where to buy is the page, and for a seller item the seller's own shop is the first thing the shopper sees under it.

## Scope

In, as drawn on S3-E:
- **The route.** `/marketplace/products/[slug]` resolves a seller product first, then a directory product. Slugs are unique across both, from 211.
- **The hero:**
  - the image;
  - the department chip, H1 with name and size, the description, and "Made by {brand} · {city} · Meet the maker". On a seller item, "Meet the maker" links to the business page;
  - a seller item shows "From {price}". A directory item shows the range, with "Price range from the brand. Stores set their own prices.";
  - **Add to my list**, which adds the item to the 215 working list, with a toast reading "Added to your list";
  - **See where to buy**, which jumps to the section.
  There's **no buy box**.
- **Where to buy:**
  - H2 "Where to buy" with "Stock lists come from the brand and can be out of date.";
  - tabs, as a real tablist with arrow keys: **Your stores · {n}**, **Other stores near you · {n}**, **Online · {n}**;
  - the default tab:
    - **a seller item opens on Online;**
    - **a directory item opens on Your stores,** or on Online when the shopper has no stores picked.
- **The Online tab, seller item.** The seller's own shop is the top row, on a light panel. It shows:
  - "{shop} · Ships to you";
  - "Sold and shipped by {shop} · Opens their site";
  - the price;
  - **Buy** with the external-link icon, which opens `external_purchase_url` in a new tab and counts through `/api/marketplace/cta-click`;
  - a "Future · Add to cart" flag.
  Other online stockists follow, each with "Price on their site" and **Open**.
- **The store tabs.** Each row shows "{store} · {street}" and "{distance} mi · Reported by the brand · updated {date}", with **Directions** and "Tell us it's not there".
  - Directions opens Google Maps with the name and address, using the `directionsUrl` from #249.
  - Stale rows show amber, per 213.
  - A picked store that isn't on the brand's list shows a dashed icon and "Not on {brand}'s stockist list yet." with **Ask {store} to carry it**. That link opens the share sheet, or copies a short note the shopper can send to the store themselves. We store and send nothing.
- **The map,** on the right at 1024px and up. It uses MapLibre from N7, lazy-loaded: the shopper's picked stores are pinned, and other stores are hollow pins. On a phone there's no map in v1, and the rows carry the distance.
- **The "Later" note:** "Live shelf checks from store partners come in a later layer. Until then this list is what the brand tells us."
- **On a phone:** the image and title side by side, then the price panel, Where to buy with the short tab names "Your stores · Nearby · Online", the rows, and **Add to my list** in a bottom bar.
- **States:**
  - no stockists yet: "No stores have been reported for this one yet." with **Suggest a store**, which uses the 216 suggestion form;
  - no stores picked: **Pick your stores**, which opens the 214 sheet;
  - couldn't load: Try again.

Out:
- A cart, beyond the "Future" flag (release item 38).
- Live stock.
- Claiming, which is 212. This page only carries its "Is this your brand? Claim it" link.

## Checks

- A seller item opens on Online with the seller's shop first. A directory item opens on Your stores. A directory item with no picked stores opens on Online.
- **Buy** opens a new tab, records one CTA click, and its URL has no added parameters.
- A directory item never shows a single price or a Buy button.
- The tabs work with the keyboard: arrow keys move between tabs, and Enter or Space selects.
- The map is lazy-loaded and doesn't block LCP. With reduced motion on, it doesn't fly to pins.
- No "Black-owned" badge, no em dashes and no parentheses in the page's strings.

## Built (2026-12-12)

No migration. Behind `FEATURE_MARKETPLACE_OPEN`: with it off, `/marketplace/products/*` is a 404. Built to the 2026-11-13 amendment, so the Checks above that mention an outbound **Buy** apply to directory Online rows only.

- **Route** `app/(public)/marketplace/products/[slug]/page.tsx`, one route for both kinds of item (211 slugs). `error.tsx` beside it shows Try Again.
- **Data** `lib/marketplace/productPage.ts` (server only), one read per page view:
  - **Seller first**, and only while the cart is on (`isShopSelling()`). An approved item outside the purchasable view, or with every variant sold out, is the **unavailable** page: a 200 with `noindex, follow`, "This Item Is No Longer Available", Visit {shop}, Browse the Shop and **More from {shop}** (up to 6, from the purchasable view). Never a 404.
  - Then **directory**: a listed row of a listed brand, with physical stockists and https Online stores.
- **Seller item:**
  - Gallery: a physical item never shows a Main or Real photo the 222 check marked AI-made (`generated` or `edited`). Styled photos stay.
  - **Buy box** (R3-1): tabular price; pickers with sold-out values disabled and "· Sold Out"; a stepper capped at stock and the 20 per line cap, with "{n} left"; **Add to Cart** with an inline note and **View Cart**; **Buy Now** adds, then opens `/cart`, because checkout needs the consent ticks there.
  - Lines: "Sold and shipped by {shop}", or "Sold by {shop}" for a digital item with "Digital download · {format}" and no shipping line; "Ships in {n} to {m} business days" with the shipping price or "Free shipping over"; "Pickup at {shop}"; "Returns: {policy}" as plain text, since there is no policy page.
  - Meet the Maker opens `/vendors/{slug}`. No outbound Buy anywhere.
  - Report This Listing (223, 7 reasons now: "Photo Looks AI-Made" and "Suspicious Seller" added) and the INFORM block (224) under the buy box.
  - The view event (241) is sent for seller items only, as before.
- **Directory item:**
  - Hero: image, department chip, H1 with name and size, "Made by {brand} · {city} · Meet the Maker", the range with "Price range from the brand. Stores set their own prices.", **Add to My List** (toast "Added to your list"), **See Where to Buy** and the 212 claim link.
  - Meet the Maker opens the brand's https site in a new tab, counted as `cta_type: 'meet-maker'`.
  - Phone: image beside the title at 112px; Add to My List moves to a bar fixed at the bottom.
- **Where to Buy** tabs: Your Stores, Other Stores Near You (Nearby on a phone) and Online, with arrow keys, Home and End.
  - Default tab: a seller item opens on Online, where its own shop is the row with **Buy Here** (to the buy box). A pickup-only seller item opens on Nearby, and Online says "This one is pickup at the shop. See Nearby." A directory item opens on Your Stores when stores are picked, else Online.
  - Your Stores counts listed picks only. Picks that don't carry it show dashed with "Not on {brand}'s stockist list yet." and **Ask {store} to Carry It** (share sheet or copy; nothing stored).
  - Nearby: other stockists within 25 miles of the shopper (Use My Location) or of the nearest picked store, nearest first, plus the shop for pickup.
  - Store rows: Directions and **Tell Us It's Not There** (213 report endpoint). Stale or reported rows in amber.
  - Online rows: "Price on their site" and **Open**, counted with the product and store (`cta-click` no longer needs a `listing_id` for a product). No added parameters.
  - States: "No stores have been reported for this one yet." with **Suggest a Store**; **Pick Your Stores** (214 sheet); the Later note at the bottom.
  - **Suggest a Store** goes to the `problem_reports` inbox like 216's Suggest a Brand: body starts "Store suggestion", the product name is read from the database, honeypot + Turnstile + 5 per 10 minutes (bucket `store_suggestion`), one email to support@ "New Store Suggestion: {product}".
- **Map** (1024px and up only): MapLibre, lazy, picked stores filled, others hollow, fitted once with no flying. No map on a phone.
- **My Stores** reads now include each store's point, so Nearby can measure from a pick.
- **Copy:** `components/marketplace/product/copy.ts`, Title Case labels, no em dashes, no parentheses, no "Black-owned".
- **Tests** `tests/product-page-217.test.ts`: tabs and keys, store rows and distances, pickers and fallbacks, price and shipping lines, the gallery AI rule, the list line, the click count without a listing, Suggest a Store, the route gating and the copy rules.
- **Removed:** the old `components/marketplace/cart/AddToCart.tsx`. The buy box took its place, including the guest cart in the browser.
