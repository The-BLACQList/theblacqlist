# Ticket 382: Since You Last Came (H5)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #602 `a8a13ce5`
**Depends on:** 379 (`FEATURE_ACCOUNT_HOME`), 380 (home city), 381 (This Week Near You).
**Gates:** behind `FEATURE_ACCOUNT_HOME`, which is on in Production since 16 Dec, so this goes live on merge. Members only; owners' page is unchanged. One migration (`20270112000000_account_visits.sql`, GATE-DATA). No email.
**Decision record:** founder, 2026-12-16 (My Account workshop): "Since You Last Came". Plan: `docs/blacqlist/product/account-home-plan.md`, ticket H5.

## Why

A member who saved places had no way to see what changed at them without opening each one. This block tells them, in five rows or fewer, what is new since they last came, so each visit has a reason.

## What Changes

**1. The window, `account_visits` (new table)**
- One row per member: `seen_at` (last visit) and `window_from` (where the block looks back to).
- No row: the last 7 days ("This Past Week").
- Back within 30 minutes: the same window, so a refresh does not empty the block.
- Otherwise: since the last visit ("Since Mon, Dec 14", in the member's zone).
- Never more than 30 days back.
- RLS: a member reads their own row only. Members cannot write it; the server moves the window with the service role, after the page has rendered (`after()`).
- Deleted with the account (cascade from `profiles`). Never shown to businesses, never used in analytics.

**2. What counts as new, `lib/account/sinceLastCame.ts` (pure) and `sinceLastCameData.ts` (reads)**
- New posts on saved pages, live now and shown under the page's plan cap. Shared with the new-post alert through `lib/listings/savedPosts.ts` (`postsSince`), so the page and the email agree.
- New deals on saved pages (only while `coupons` is on).
- New upcoming events put up by an organiser the member saved.
- At most two businesses new in the member's city that match their interests and are not saved, only to fill.
- Five rows at most, two per business, newest first. Hidden when nothing is new. No "more" link: a note, not a feed.
- Every read fails quiet. A missing `account_visits` table reads as a first visit, so the code and the migration can land in either order.

**3. The block, `components/account/SinceYouLastCame.tsx`**
- Sits beside Pick Up Where You Left Off (two columns on wide screens; either alone takes the row), under This Week Near You.

## Migration

- `supabase/migrations/20270112000000_account_visits.sql`. DOWN: `DROP TABLE IF EXISTS account_visits;`.
- Applied by SQL file with `supabase db query --linked`, logged under GATE-DATA. Never `db push`.
- Staging first; Production after the founder's merge OK.

## Tests

- `tests/since-last-came-382.test.ts`: the window rules (first visit, 30 minutes, since the last visit, 30-day cap, a broken row); five rows, two per business, new places only to fill; the label in Eastern and Pacific; `postsSince`; `loadSinceLastCame` lists newest first and writes nothing, names the event's own listing in the embed, reads a missing table as a first visit, skips reads with no saves, drops a failed source; `bumpVisit` upserts the next window and never throws.
- `tests/migrations/account-visits.test.ts`: own row only, no member writes, nothing signed out, the window never after the visit, cascade, runs twice, DOWN clean.
- `tests/notify-cron-365.test.ts` still passes on the shared `postsSince`.
