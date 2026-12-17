# Ticket 385: Picked for You This Week, the Engine (My Account Round 2)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #608 `c08a3606` (2026-12-16)
**Depends on:** 379 (Recommended from interests and home city), 380 (home city), 381 (`yourWeek.ts`: `seededIndex`, `weekWindow`, the fresh and Featured reads).
**Gates:** the new flag `FEATURE_ACCOUNT_FOR_YOU`. It follows the default: on in Preview, off in Production until the founder says yes. Nothing reads the engine yet; 386 puts it on the page. No migration, no email, no model.
**Decision record:** founder, 2026-12-16, My Account visual workshop (https://claude.ai/artifact/TEQgeEpuGkTaZFA8zbhQ5K): Direction B, Magazine Rows; keep the generic reasons ("New in Atlanta", "Popular", "Featured") next to the personal ones. Plan: `docs/blacqlist/product/account-for-you-plan.md`.

## Why

The new page opens on Your Pick This Week and four more picks, each with the reason it was picked. Most accounts are new (no saves, no interests), so the picks must work with nothing saved and get more personal as the member saves, looks and picks interests.

## Scope

- **`lib/account/picks.ts` (pure):** `composePicks(input)` returns `{ cover, more }`, five picks in all, each with a `reasonKind` and its `reason` words. Reasons, strongest first:

  | Reason | Words |
  |---|---|
  | saved | Because You Saved {Place} |
  | viewed | Because You Looked at {Place} |
  | interest | You Like {Interest} |
  | new | New in {City} (New on The BLACQList without a city) |
  | popular | Popular in {City} (Popular on The BLACQList without a city) |
  | featured | Featured This Week |

- **The mix:** strongest first, with at most 2 from one reason and at most 3 personal ones, so the generic reasons still show. Then a top-up from whatever is left, so there are five whenever five exist.
- **Never** a saved place, and never one place twice.
- **Fixed for the week:** a seeded shuffle by member and ISO week (`weekOrder`, built on `seededIndex`). The order the reads come back in doesn't change the picks.
- **`lib/account/picksData.ts` (reads):** `loadPicks(supabase, userId, { interests })`. It never throws: each read fails quiet, and with every read failed there are no picks.
  - **The last 3 saves** are the "Because You Saved" anchors.
  - **Up to 3 places looked at** in the last 14 days, not saved and not their own, are the "Because You Looked at" anchors. They come from the member's own `analytics_events` page views, as in Pick Up Where You Left Off.
  - **Interests** map to their categories via `recommendCategoryIds`.
  - **Places in those categories:** most saved first, home city first.
  - **Popular:** the 12 most saved in the home city (nationwide without one).
  - **New in the city:** `readFresh`. **Featured:** `readFeatured`. Both are now exported from `yourWeekData.ts` and unchanged.
- **The flag:** `accountForYou` → `FEATURE_ACCOUNT_FOR_YOU` in `lib/env.ts` and `.env.example`, plus the Preview flag list in `tests/feature-flags.test.ts`.

## Tests

- `tests/account-picks-385.test.ts`:
  - the reason words;
  - a new member gets 5 generic picks;
  - the top-up;
  - no city gives The BLACQList wording;
  - an active member's order and caps;
  - never a saved place or one twice;
  - the interest reason;
  - fixed within the week, new the next, stable against read order.
- `tests/account-picks-data-385.test.ts`: saves and views become reasons, and every read failing gives no picks.

## Next

386 adds the cover, the wide cards and the swipe rows, and puts Your Pick This Week and More Picks for You on My Account under the flag.
