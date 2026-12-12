# Ticket 216: Department pages, sidebar filters with chips on a phone

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #533 `56967d40` into `staging/shop` (not main), 2026-12-12
**Depends on:** 211. The "In your stores" filter needs 213 and 214, and stays hidden until both merge.
**Gates:** no migration. Behind `FEATURE_MARKETPLACE_OPEN`.
**Amended 2026-11-13 (one cart):**
- Seller items come from the 221 purchasable view only. Counts and filters never include a sold-out, unapproved or suspended item.
- Add a **Digital** option under How you get it, for seller items whose `product_kind` is `digital`.
**Decision record:** S6 A (founder, 2026-11-08). The States board, Empty department.

## Why

Browsing by department is how Shop feels wide when a shopper has no list.

## Scope

In, as drawn on S6-A:
- **The route** `/marketplace/d/[department]`, plus Services, which links to the existing `/marketplace/services`.
- **The header:**
  - breadcrumb `Shop / {department}`;
  - H1;
  - the count line: "{n} products from {m} Black-owned brands";
  - Sort, with Most saved as the default, and Newest and Price low to high.
  If there's no saved count yet, Most saved falls back to Newest.
- **The sidebar,** at 1024px and up, with three groups. Each option shows its count:
  - **How you get it:** Ships to you, In your stores, Near you;
  - **Type:** the department's types from `lib/marketplace/departments.ts`;
  - **Price:** Under $15, $15 to $35, Over $35. A directory item counts in a band when its range overlaps that band.
  Filters apply on change, show as chips above the grid that can each be removed, and include **Clear all filters**. Filter state lives in the URL.
- **On a phone:** a **Filters** button with the active count opens a sheet. Active filters show as chips that scroll sideways.
- **The grid** uses the 215 cards.
- **States:**
  - Empty department: "Nothing in {department} yet." with "Know a brand that belongs here?", **Suggest a brand** and **Browse other departments**;
  - filters with no results: "No products match these filters" with Clear filters;
  - loading: a skeleton that matches the card grid;
  - couldn't load: Try again.
- **Suggest a brand.** A small form takes the brand name, a link and an optional note, and writes to the existing contact or suggestion inbox. Use what `/add-business` suggestions use today. No new table.

Out:
- Saved counts, if no save exists yet. Use Newest and leave a TODO.
- Custom price ranges.

## Checks

- Every filter combination survives a reload and a shared link.
- An unknown filter value in the URL returns the unfiltered page, not an error.
- Counts match the grid for each filter, with a test on fixture data.
- The phone chip row scrolls on its own, and the page never scrolls sideways at 375px.

## Built (2026-12-12)

No migration. Behind `FEATURE_MARKETPLACE_OPEN`: with it off, `/marketplace/d/*` is a 404.

- **Route** `app/(public)/marketplace/d/[department]/page.tsx`.
  - The flag and the department are checked before anything streams, so an unknown department is a real 404. `services` redirects to `/marketplace/services`.
  - Breadcrumb `Shop / {department}` and the h1 first. The products stream in under a skeleton of the grid (`GridSkeleton`).
  - `error.tsx` beside it shows Try Again (Next 16 `retry`).
  - The canonical URL is the bare department, so filter combinations aren't indexed as separate pages.
- **Data** `lib/marketplace/departmentPage.ts` (server only), one read per page view:
  - seller items from the purchasable view only, and none until the cart is on (`isShopSelling()`);
  - directory items: listed rows of listed brands;
  - approved stockists at active physical stores, for In Your Stores (store id) and Near You (store point);
  - the shop's point from `listing_details_business` for seller items with pickup.
  - Up to 500 of each kind per department.
- **Filters** `lib/marketplace/departmentFilters.ts`, pure and shared by the server's first render, the browser and the tests.
  - URL: `?get=ships,stores&type=hair-care&price=15-35&sort=price`, plus `lat`/`lng` for Near You, rounded to 3 decimals as on Discover. An unknown value is dropped, so a broken link shows the unfiltered page.
  - Options in one group widen; groups narrow each other. Each option's count is the grid it would give, with the other groups applied.
  - Price bands are inclusive ($35.00 is in $15 to $35). A directory range counts in each band it overlaps.
  - Changes apply at once and go back to the address bar with `history.replaceState`, no server trip.
- **How You Get It:** Ships to You, In Your Stores, Near You, Digital.
  - In Your Stores reads the shopper's My Stores picks (214). With none picked it says "Pick your stores to see Black-owned brands on their shelves." with **Pick Stores**.
  - Near You asks for the browser's location when ticked, then matches anything within 25 miles: a stockist store, or the seller's shop for pickup items. A refusal says how to turn location back on.
- **Sort:** Newest (default) and Price Low to High. Most Saved waits for product saves (TODO in the code); `sort=saved` falls back to Newest.
- **Phone:** a **Filters (n)** button opens a bottom sheet with the same groups and **Show {n} Results**. The chips row scrolls sideways on its own; at 1024px and up the sidebar shows and the chips wrap.
- **Cards:** the 215 `ShopItemCard`, without the department chip on its own department.
- **Suggest a Brand** (empty department): brand name, link, optional note.
  - `/add-business` makes draft listings rather than writing to an inbox, so suggestions go to the existing `problem_reports` inbox that `/admin/feedback` reads. `page_path` is the department page and the body starts "Brand suggestion".
  - Open to signed-out shoppers, with the honeypot, Turnstile and 5 per 10 minutes per account or IP (bucket `brand_suggestion`).
  - support@ gets one email, "New Brand Suggestion: {department}".
- **Tests** `tests/department-pages-216.test.ts`: URL round trip for each combination, unknown values, counts equal the grid on fixtures, price overlap, Near You distance, sort, the suggest action against doubles, the route gating, the server/client split and the copy rules.

- **Preview check** (2026-12-12, `staging/shop` after #533): 32/32 at 375px and 1280px.
  - Filters reach the URL, survive a reload and a shared link; unknown values give the unfiltered page.
  - Option counts equal the grid. `/d/nope` is a 404 and `/d/services` redirects.
  - At 375px six chips scroll on their own while the page stays put. The Suggest dialog opens; nothing was sent.
  - Follow-ups #534 and #535: **Filters (n)** wrapped onto two lines beside Sort on a phone. It now stays on one line, and on a phone the Sort box takes the rest of the row and shrinks, so the page never scrolls sideways.
