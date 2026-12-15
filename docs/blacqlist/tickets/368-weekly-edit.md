# Ticket 368: The Weekly Edit and the Owner Weekly Note

**Phase:** V1.5 · **Priority:** P1 · **Status:** In progress, `staging/shop`
**Depends on:** 365 (notify cron, prefs, footer), 367 (One Thing Today), 369 (habit links), 364 (Saved Lists), 236 (Featured awards).
**Gates:** `FEATURE_HABITS`, `EMAIL_PREFS_SECRET` and `SENDER_POSTAL_ADDRESS`. Both emails are opt-in and off by default. The founder's GATE-COMMS copy OK in `/admin/email-preview` comes before the flag goes on. Ships to `staging/shop` and reaches production with the Shop.
**Decision record:** founder, 2026-12-14: D5, the Weekly Edit goes out Thursday around 8am local. Founder, 2026-12-15: habit scope "Above + Weekly Edit". Plan: `docs/blacqlist/product/habit-plan.md`, B5.

## Why

Members need one calm reason a week to come back. Owners need one short note that says what happened and what to do next.

## Scope

- **One job, the hourly notify cron** (`app/api/cron/notify/route.ts`). It runs `runWeeklyJob` (`lib/notify/weeklyJob.tsx`) after the alert job, using the same service client. If either job fails, the cron returns 500.
- **When:** Thursday, 8:00 to 8:59 in the member's time zone. Each email has the send ref `weekly_edit:<local date>` or `owner_weekly:<local date>`, so it goes once a week. Neither email counts toward the 2-a-week alert cap.
- **The Weekly Edit** (`WeeklyEditEmail`, `lib/email/templates/habit-weekly.tsx`). A section only shows when it has something real in it. The Edit is skipped when fewer than 2 sections do.
  - **New Since You Last Looked:** saved lists with new options, up to 3.
  - **This Weekend Near {city}:** published events in the home city over the next 4 days, up to 3.
  - **One Business to Know:** last week's earned Featured. The home city's winner comes first, else the top winner. Events and jobs are left out.
  - **Your Footprint:** the member's Counted Spend. Approved receipts only.
  - **The Collective in {month}:** on the first Thursday of the month, last month's national totals. It uses the shared read The Collective page uses (`readCountedSpend`), so every row counts and opted-out spend is left out. The same 5-receipt hold applies.
- **The owner weekly note** (`OwnerWeeklyEmail`). It covers the owner's newest live page.
  - **The Last 7 Days:** page views and saves, on a plan with numbers only. A Free page shows no numbers.
  - **Waiting for You:** what Needs You shows. That means messages to answer, receipts to check and reviews to reply to.
  - **One Thing to Try:** One Thing Today, as Business Home picks it.
- Every link goes through `habitLink`, so opens are counted (369).
- **Previews:** "Weekly Edit" and "Owner Weekly Note" are under Habit Emails in `/admin/email-preview`.

## Known Limits

- **National fallbacks:** the Collective recap is national, because one city rarely passes the 5-receipt hold. Featured falls back to the national top winner.
- **Several pages:** the owner note covers only the newest page.
- **Unread messages** are counted in code. The RPC needs a signed-in session, and the cron has none.

## Tests

- `tests/weekly-edit-368.test.ts`:
  - the Thursday 8am clock and the first Thursday rule;
  - the gates: flag, secret and postal address;
  - the Edit's sections, and the skip under 2 sections;
  - the home city's Featured pick first;
  - the Collective hold under 5 receipts;
  - owner stats on Starter and none on Free;
  - no note without a page;
  - owner scoping;
  - no banned words in the rendered copy.
- `tests/notify-cron-route-368.test.ts`: the cron runs both jobs with one service client. A weekly failure is a 500 after the alerts ran. Nothing runs with the flag off.
