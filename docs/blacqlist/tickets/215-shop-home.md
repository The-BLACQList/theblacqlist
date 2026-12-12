# Ticket 215: The Shop home, search first with a list tray

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #532 `86f6047f` into `staging/shop` (not main), 2026-12-12
**Depends on:** 210, 211. The "Shop my list" button needs 218, and until then it's hidden.
**Gates:** no migration. Behind `FEATURE_MARKETPLACE_OPEN`.
**Amended 2026-11-13 (one cart):**
- Seller cards read from the 221 purchasable view, so sold-out items never appear.
- "Ships to you · {price}" links to the product page.
- A small cart icon with a count joins the Shop header when `FEATURE_CART` is on, from 225.
- Add to cart on cards waits for a round 3 pick; it's not in v1.
**Amended 2026-12-11 (round 7):** the layout is now **R7-1 B, list first** (founder, 2026-12-11), drawn on the Shop canvas and described in `design/marketplace-workshop-2026-11.md` § Rounds 3 to 7. A full-width Shop My List card with saved lists opens the page, then the featured band, then full-width rows 5 across. There's no side tray on a computer and no bottom bar on a phone. Where Scope below says "list tray" or "bottom bar", read the R7-1 B list card.
**Decision record:** S1 B (founder, 2026-11-08). The founder's list inputs for v1: type or paste, chat with Cue, or reorder a saved list.

## Why

This page is the "first shop" front door. The search bar and departments make it wide, and the list tray is where the list starts.

## Scope

In, as drawn on S1-B:
- **The department bar** under the header, in this order: Grocery & pantry, Produce, meat & seafood, Beauty & hair, Clothing & shoes, Home & kitchen, Kids & baby, Health & wellness, Services. It scrolls sideways with no scrollbar, and the active department has `aria-current`.
- **The hero:** "Black-owned, starting with dinner." The body: "Groceries, produce and meat, then clothes, beauty and home. Start with your list and Cue does the looking."
- **Department rails.** Product cards mix seller and directory items, and each rail has "See more", which goes to the department page from 216. Each card shows:
  - a cutout image;
  - the department chip, name and "Made by {brand} · {city}";
  - one of three how-you-get-it lines: "{range} at stores", "Ships to you · {price}" or "Near you · {distance}".
- **The list tray,** on the right at 1024px and up:
  - "What's on your list?" with a textarea, where typing and pasting both work;
  - quick starts, which prefill the textarea: Cookout for 12, This week's groceries, Wash day;
  - **Shop my list**;
  - the Cue AI note;
  - "Chat with Cue instead";
  - "Reorder a saved list", shown only when signed in with saved lists.
- **The working list:**
  - lives on the device in localStorage, as one list of up to 30 lines;
  - is shared with "Add to my list" on product pages (217);
  - lives in `lib/marketplace/workingList.ts`.
- **On a phone,** the tray becomes a bottom bar with **Shop my list** and **Add items**, which opens the tray as a sheet.
- **The four states:**
  - loading: skeleton rails;
  - an empty department rail: hidden from the home page;
  - couldn't load: "We couldn't load this just now" with Try again;
  - success.

Out:
- Matching the list, which is 218. Until 218 merges, **Shop my list** and the quick starts are hidden behind `FEATURE_AI_ASSISTANT`, and the tray shows the working list only.
- Personalized rails.

## Built (2026-12-11)

As R7-1 B, list first, behind `FEATURE_MARKETPLACE_OPEN`. With the flag off, `/marketplace` keeps the page from before 215 and the plain loader.

- **The page,** `app/(public)/marketplace/(index)/page.tsx`, top to bottom:
  - **the list card** (`components/marketplace/home/ShopListCard.tsx`): "Your List" with "What's on Your List?", a textarea that saves to the working list 400 ms after typing stops and on blur, "N of 30 lines saved on this device", and Clear List;
  - **the dark featured band** (`FeaturedBand.tsx`), which holds the page's h1: "This Week in the Shop", "Black-Owned, Starting with Dinner", the body line, then Shop Grocery & Pantry and See New Arrivals. The board's photo slot is left out until there's a real photo;
  - **three rows, 5 across** on a computer, 4 on a tablet, 2 on a phone (the fifth card waits for the computer width): Best Sellers in Grocery & Pantry, Shops to Know (3 storefront cards, See More Shops to `/vendors`), and At Stores Near You with its note.
  - No side tray, no bottom bar on a phone.
- **The department bar** (`DepartmentBar.tsx`) sits in the Shop layout beside the My Stores chip, so it shows on every Shop page. It scrolls sideways with no scrollbar, and the department in the path gets `aria-current="page"`. Services go to `/marketplace/services`, the rest to `/marketplace/d/{department}` (216).
- **Cards** (`ShopItemCard.tsx`, words in `lib/marketplace/shopItem.ts`): a cutout image, the department chip, the name, "Made by {brand} · {city}" and one line in tabular figures: "Ships to you · $9.00", "Pickup at the shop · $9.00", "Instant download · $9.00", "$6 to $8 at stores" ("About $8 at stores" when both ends match) or "Near you · 0.8 mi". No badge, no Add to Cart: the whole card opens `/marketplace/products/{slug}`.
- **Rows** (`lib/marketplace/shopHome.ts`, service client, one `Promise.all`):
  - featured: grocery seller items from the purchasable view, most units sold in paid or partly refunded orders first. Until something in the department has sold, the row is "New in Grocery & Pantry", newest first, so the title never claims sales we don't have. Empty until the cart is on;
  - Shops to Know: the storefronts with the most items in the purchasable view;
  - At Stores Near You: the newest 5 listed directory items from listed brands.
- **The working list** (`lib/marketplace/workingList.ts`): localStorage key `bq_working_list_v1`, up to 30 lines of up to 120 characters. Typing or pasting splits on new lines, commas and semicolons, strips bullets and checkboxes, and drops repeats. `addToWorkingList` is ready for "Add to my list" on the product page (217). Other tabs follow through the `storage` event. If the device won't store it, the list stays for the page.
- **States:** a skeleton in the home's own shape (`loading.tsx`); an empty row isn't drawn; a failed read throws to `(index)/error.tsx`, "We Couldn't Load This Just Now" with Try Again (Next 16 `retry`, so it refetches). A cached page stays up while it revalidates.
- **Focus:** every control has an amber outline; cards ring the whole card when the stretched link has focus. The My Stores chip moved from a gold ring to the same amber outline.

Changes from the Scope:
- **No Shop search box.** It isn't in R7-1 B's In list, and the site header keeps its own search. Tab order is header, department bar, list card, band, rows.
- **Cue parts wait for 218.** Shop My List, the Try chips, the Cue mark, the AI note and Chat with Cue Instead are built but need `FEATURE_AI_ASSISTANT` and `LIST_MATCHING_READY`, which is false until 218 flips it. Your Saved Lists joins the card with 219.
- **Directory cards 404 until 217.** The product page serves purchasable seller items only for now; 217 adds directory items at the same URL.
- **"With" is lower case** in "Starting with Dinner" and "Chat with Cue Instead", as the sitewide Title Case guard requires.
- **"Pickup at the shop"** replaces "Pickup only", since the copy rules rule out "only".

Tests: `tests/shop-home-215.test.ts` (29).

## Checks

- No sideways page scroll at 375px. Only the department bar scrolls.
- A directory card never shows a single price, only the range with "at stores".
- No "Black-owned" badge on any card.
- The working list survives a reload, and an item added on a product page shows in the tray.
- Keyboard: tab order runs header, department bar, search, rails, tray. Every control has a visible amber focus ring.
