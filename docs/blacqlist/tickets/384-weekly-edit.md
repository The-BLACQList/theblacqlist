# Ticket 384: The Weekly Edit on the Shared Builder (H7)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #604 `092929ec` (2026-12-16)
**Depends on:** 361 and 378 (prefs, sends, footer, notify cron), 368 (the Thursday emails, on `staging/shop`), 381 (This Week Near You), 382 (Since You Last Came).
**Gates:** behind `FEATURE_HABITS`, off in Production. Nothing sends until the founder OKs the copy in `/admin/email-preview` (GATE-COMMS) and the flag, `EMAIL_PREFS_SECRET` and `SENDER_POSTAL_ADDRESS` are set. Opt-in: only members who turn on the Weekly Edit or the weekly business note. No migration.
**Decision record:** founder, 2026-12-14: D5, Thursday around 8am local. Founder, 2026-12-16 (My Account workshop): "plan week to week for the user"; one weekly builder shared by the page and the Edit. Plan: `docs/blacqlist/product/account-home-plan.md`, ticket H7.

## Why

The account page now plans the member's week. The Thursday email should tell the same story, so the email and the page never disagree, and bring them back to My Account.

## Scope

- **One job, the hourly notify cron** (`app/api/cron/notify/route.ts`). After the alert job, it runs `runWeeklyJob` (`lib/notify/weeklyJob.tsx`) with the same service client. A weekly failure still lets the alerts land, and either failure makes the run a 500.
- **When:** Thursday, 8:00 to 8:59 in the member's zone. Ref `weekly_edit:<local date>` or `owner_weekly:<local date>`, so once a week. Neither counts toward the 2-a-week alert cap.
- **The Weekly Edit** (`WeeklyEditEmail`, `lib/email/templates/habit-weekly.tsx`). A section shows only with something in it, and the Edit is skipped under 2 sections.
  - **This Week Near {City}:** the cards `loadYourWeek` builds for the page, in the page's order, with the card's label and byline. With no city, or when the week fell back to Featured from anywhere, the heading is "Worth a Look This Week".
  - **One Business to Know:** the page's weekly pick, in its own section.
  - **New From Places You Saved:** new posts, deals and events from saved places in the last 7 days. `loadSinceLastCame` with a fixed `from`: it neither reads nor moves the page's visit window, and leaves out new local businesses.
  - The button opens My Account.
- **One read per city:** a `WeekShare` for the run memoises each city's events, posts, deals and new businesses, and last week's Featured. Each member's own reads (city, zone, saves, interests) stay per member. The page passes no share.
- **The owner weekly note** (`OwnerWeeklyEmail`), as on `staging/shop` without its Shop part: the newest page's last 7 days on a plan with numbers, what Needs You shows (with `canReply` by plan), and One Thing Today.
- **One Thing Today** (`lib/dashboard/oneThing.ts`) comes over from 367 as the pure picker only. Business Home's card stays on `staging/shop`.
- **Previews:** "Weekly Edit" and "Owner Weekly Note" are under Habit Emails in `/admin/email-preview`.

## Left Out on Main

- **The Shop's list section** (New Since You Last Looked): stays on `staging/shop`.
- **Your Footprint and the monthly Collective recap:** off while The Collective is covered.
- **The owner note's Shop part:** stays on `staging/shop`.

## Known Limits

- **Several pages:** the owner note covers only the newest page.
- **Unread messages** are counted in code. The RPC needs a signed-in session, and the cron has none.
- **H8:** merging main into `staging/shop` must keep main's Edit and add back the Shop sections there.

## Tests

- `tests/weekly-edit-384.test.ts`:
  - the Thursday clock;
  - the gates: flag, secret and postal address;
  - the page's cards, card for card, in the Edit, the pick in its own section;
  - Featured from anywhere is never called "near";
  - the skip under 2 sections, a held claim, no address;
  - one member failing does not stop the next;
  - one city read per run, shared across members;
  - the saved-places window: no visit row read, 7 days back;
  - the owner note: numbers on Starter, none on Free, no page, owner scoping;
  - no banned words in the previews;
  - the cron runs both jobs with one service client.
- `tests/one-thing-today-367.test.ts`: the picker, ported.
