# Ticket 381: This Week Near You (H4)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #599 `627d4a43`
**Depends on:** 379 (`FEATURE_ACCOUNT_HOME`), 380 (home city).
**Gates:** behind `FEATURE_ACCOUNT_HOME` (on in Preview, off in Production until the founder says yes). Members only; owners' page is unchanged. No migration, no email.
**Decision record:** founder, 2026-12-16 (My Account workshop): "This Week Near You" leads, large cards, "plan week to week for the user". Plan: `docs/blacqlist/product/account-home-plan.md`, ticket H4.

## Why

My Account only looked back: lifetime stats and past saves. Nothing on it changed from week to week, so there was no reason to come back. This block gives a member something new every week, in their own city.

## What Changes

**1. One weekly builder, `lib/account/yourWeek.ts` (pure)**
- `weekWindow(now, tz)`: from now to the start of next Monday in the member's zone (their Notifications zone, else Eastern). Holds across DST. Label like "Thu, Dec 17 to Sun, Dec 20".
- The ladder, first rung with something leads:
  1. Events in the member's city this week.
  2. Live posts (the Happening Now read, so plan limits apply) and live deals (only while `coupons` is on).
  3. Businesses new in the city in the last 14 days.
  4. Last week's Featured, nationwide.
- Interests and saves change the order inside a rung; they never hide anything.
- **One Business to Know:** local Featured or a new local business, else Featured from anywhere. Never one the member saved. Fixed per member per ISO week (a seeded pick), so it does not move between visits.
- One card per business, three cards at most: one large, two medium.
- H7 builds the Thursday Weekly Edit from the same builder, so the page and the email match.

**2. The reads, `lib/account/yourWeekData.ts`**
- `loadYourWeek(supabase, userId, { interests })`, on the member's own session. Every read fails quiet: a missing rung beats a broken page.

**3. The block, `components/account/ThisWeekNearYou.tsx`**
- Heading "This Week Near You", the city and dates, a link to the city page.
- No place saved: the Where Do You Call Home? card (380) sits inside the block, with Featured from everywhere under it.
- A place but no city close by: one line says The BLACQList isn't in their area yet, with the best from everywhere.
- A quiet week: one calm line, no empty boxes.
- The Weekly Edit offer (361, one tap) sits under the cards while habits is on; the separate offer card is not shown twice.

**4. My Account** renders the block under the greeting for members. H6 does the full reorder.

## Tests

- `tests/your-week-381.test.ts`: week windows in Eastern and Pacific, Sunday and Monday, both DST changes, unknown zone; ISO weeks at New Year; each ladder rung and the empty week; interests then saves; one card per business; the pick is stable, changes by week, skips saves, falls back to anywhere; `loadYourWeek` filters by city and week, skips city reads with no city, and drops a failed rung.
