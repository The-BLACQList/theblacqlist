# Ticket 386: Your Pick This Week and More Picks for You (My Account Round 2)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #609 `e5eed746` (2026-12-16)
**Depends on:** 385 (the picks engine, `lib/account/picks.ts` and `picksData.ts`).
**Gates:** `FEATURE_ACCOUNT_FOR_YOU`, on top of `FEATURE_ACCOUNT_HOME`; members only. It is on in Preview and off in Production until the founder says yes. No migration, no email, no new reads.
**Decision record:** founder, 2026-12-16, My Account visual workshop (https://claude.ai/artifact/TEQgeEpuGkTaZFA8zbhQ5K): Direction B, Magazine Rows, with wide cards. Plan: `docs/blacqlist/product/account-for-you-plan.md`.

## Why

The founder found My Account dry, with events at the top. Direction B opens on one large, personal card and a row of wide cards, each saying why it was picked.

## Scope

- **Your Pick This Week** (`components/account/forYou/PickCover.tsx`):
  - The cover, one photo across the page (4:5 on phones, 16:9 on tablets, 21:9 on desktops).
  - Over its lower edge: the reason, the name, the category and city, and View Page.
  - Save sits in the corner.
  - With no photo, the brand fallback.
- **More Picks for You** (`MorePicks.tsx`, `PickCard.tsx`):
  - The other four picks as wide 3:2 cards, each with its reason chip and Save.
  - They sit in the shared swipe row `CardCarousel`, so swipe, the arrows and the keys work as on the home page.
  - A stamp says **New Picks Every Thursday**.
- **Save:** reuses `SaveIconButton`, the bookmark used across the site, rather than a heart.
  - The bookmark is the product's one Save sign, so a pick saved here shows as saved everywhere.
  - Save sits beside the link, never inside it.
  - A pick is never a saved place (385), so Save starts empty.
- **The pick week turns over on Thursday:**
  - `pickWeekOf(now, zone)` is the ISO week of three days ago in the member's own zone. The picks change at midnight going into Thursday, the morning the Weekly Edit goes out, which keeps the stamp true.
  - 385 turned over on Monday.
- **On the page** (`PicksIsland.tsx`):
  - Streams in behind its own Suspense, like the other heavy blocks (383).
  - With no picks it shows nothing and leaves no gap.
  - Under the greeting, for members with the flag on; the rest of the member order is unchanged for now.
  - Owners and flag-off are exactly as before.

## Tests

`tests/account-pick-cards-386.test.ts`:
- the week turns over going into Thursday, local, and follows the member's zone;
- the cover shows the reason, name, place, View Page and Save, with Save outside the link;
- the fallback image shows when there is no photo;
- four wide cards in the row, each with its reason and Save, plus the stamp;
- nothing shows with no picks;
- the island reads the member's picks;
- the page places it under the greeting, for members with the flag on.

## Next

387: Tune Your Picks, the interest chips shown until 3 are picked.
