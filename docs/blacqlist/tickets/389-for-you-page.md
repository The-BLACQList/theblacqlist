# Ticket 389: The For You Page (My Account Round 2)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged (#612 `2161bb31`)
**Depends on:** 384 (the week, the City card, the Weekly Edit offer), 385–388 (the picks, Tune, Your Places).
**Gates:** `FEATURE_ACCOUNT_FOR_YOU`, on top of `FEATURE_ACCOUNT_HOME`; members only. It is on in Preview and off in Production until the founder says yes. No migration.
**Decision record:** founder, 2026-12-16, My Account visual workshop (https://claude.ai/artifact/TEQgeEpuGkTaZFA8zbhQ5K): Direction B with wide cards, Pick Up Where You Left Off, a light greeting with summary chips, This Week Near You lower on the page.

## Why

The last piece of the For You page: a greeting that says what changed, the places they looked at, the week as cards rather than a list, and the account links as tiles instead of a stats strip and a menu.

## Scope

- **The greeting (`lib/account/greeting.ts`, `ForYouGreeting.tsx`):**
  - Light, no black band: the date and city, then "Good Morning, Ana." (Afternoon from noon, Evening from 5 PM) in the member's time zone. No name: "Good Morning."
  - Up to three chips, each a link to its block:
    - active member: {n} Updates From Your Places · {n} New Picks This Week · {Sat}: {event at a saved place};
    - new member: {n} Picks for You This Week · Tell Us What You Like (under 3 interests) · Save Your First Place.
  - The chips stream in on their own; they share the reads with the blocks below (`lib/account/forYouReads.ts`, React `cache`), so nothing is read twice.
  - A claim in review shows under the greeting, as before.
- **Pick Up Where You Left Off (`lib/account/lookedAt.ts`, `lookedAtData.ts`, `LookedAtRows.tsx`):** places viewed in the last 14 days, newest first, not saved, not their own; a wide row of up to 6 with Save on each. The Finish Adding Your Business link stays above it when a draft is in this browser.
- **Because You Looked at {Place}:** places in the same category as the newest viewed place, home city first, by saves; never a place already viewed, saved or picked this week; shown only with 2 or more.
- **This Week Near You (`WeekRow.tsx`):** low on the page, the same week as before (384) as a row of cards. An event shows its day on the photo and the place under the title; a card from a saved place says Your Place. A quiet week is one line. The City card and the Weekly Edit offer stay.
- **Your Account (`lib/account/tiles.ts`, `AccountTiles.tsx`):** All Saved, Recently Viewed, Recommended, My Reviews, My Receipts, The Collective (and My Claims when there is one), each with its count or status; one dark Claim Your Page tile.
- **Footer:** Settings, Notifications (only with `FEATURE_HABITS`), Sign Out.
- **The order (`ForYouHome.tsx`):** greeting · Your Pick This Week + More Picks for You · Tune Your Picks · Your Places, Updated · Pick Up Where You Left Off + Because You Looked at · This Week Near You · Your Account · footer.
- Owners and the flag-off page are unchanged.

## Out of Scope

- Turning the flag on in Production: after a Preview walk-through, on the founder's OK.

## Tests

- `tests/account-for-you-page-389.test.ts`: the greeting by time zone, the chips (new and active, order, the cap, singulars), Pick Up and Because (dedupe, saved, own, home city first, the minimum), Save beside the link, the week row (the day, Your Place, the quiet line), the tiles and their numbers, the page order, every chip's target, Notifications only with habits, owners unchanged.
- 386, 387 and 388's order checks now read `ForYouHome.tsx`.
