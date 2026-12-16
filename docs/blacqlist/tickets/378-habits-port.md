# Ticket 378: Habit Emails Come to Main (H1)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #595 `627a1a53` 2026-12-16; prod migration applied by SQL file
**Depends on:** 361, 365, 366, 369 (built and merged on `staging/shop`).
**Gates:** behind `FEATURE_HABITS`, closed everywhere by default. Any send also needs `EMAIL_PREFS_SECRET` and `SENDER_POSTAL_ADDRESS`. Migration `20270107000000_notification_prefs.sql`, byte for byte as on `staging/shop`.
**Decision record:** founder, 2026-12-16 (My Account workshop): "Bring them now". The non-Shop habit work comes to main without waiting for the Shop. Plan: `docs/blacqlist/product/account-home-plan.md`, ticket H1.

## Why

The habit emails were built on `staging/shop` to ship with the Shop. Most of them don't need the Shop:
- the switches
- the unsubscribe
- the Notifications page
- A Business Replied
- the new-post alert
- the habit measures

Bringing them now lets My Account (H2–H7) build on them.

## What Comes Over

**1. Notifications Foundation (361), whole**
- `notification_prefs` and `notification_sends`.
- One-click unsubscribe, the `/account/notifications` page, and the Weekly Edit card.
- Changes from `staging/shop`:
  - The Shop-only switches (Back in Stock, Reorder Reminders) are hidden unless `marketplaceOpen` is on, or the member already has them on.
  - "List alerts" is relabelled **New from Places You Saved**. On main it only covers new posts from saved businesses.
  - The Weekly Edit hint and card say "what is on near you and new from places you saved". The Shop list wording is gone.

**2. The Hourly Notify Cron (365), new-post sender only**
- `/api/cron/notify`, at 20 past each hour (`vercel.ts`).
- It sends one email for a live post, started in the last day, on a business the member saved. It reads posts only while Happening Now is on.
- Waking hours only (8:00–20:59 local), one alert a run, under the 2-a-week cap. Every send is claimed first.
- With the flag off, it reads and sends nothing.

**3. A Business Replied (366), whole**
- When an owner answers in a thread, the customer gets one email a day per chat, if their switch is on.

**4. Habit Measures (369), non-Shop part**
- `/api/email/go`: the email link counter, for paths on this site only.
- The server-only events `EMAIL_LINK_OPENED`, `SAVED_LIST_USED` and `SHOP_MY_LIST_USED`.
- WMAU in the weekly KPIs.
- List-use recording stays on the Shop routes.

**5. Habit Email Previews**
- `/admin/email-preview` shows New Post and Business Replied, so the founder can approve the copy (GATE-COMMS).

## Stays on `staging/shop`

- 364: new on your lists, Remind Me, `stock_events`.
- The 365 senders: reorder, back in stock, new match.
- `lib/analytics/habits.ts` (`trackListUse`) and the Shop route hunks of 369.
- Their previews and tests.

## Merging Back (H8)

When main is merged into `staging/shop`:
- Keep main's structure.
- Add back the Shop senders in `notifyJob.tsx`, the Shop templates in `habit-alerts.tsx`, the Shop previews, the Shop env lines, and the Shop tests (`notify-cron-365`, `habit-measure-369`).

## Files

- **Cherry-picked from 3d5adee3 (361):**
  - Conflicts resolved: `.env.example`, `app/account/(overview)/page.tsx`, `lib/supabase/types.ts`, the env checklist (new Group F1) and this index.
- **Copied as-is:**
  - `lib/notify/clock.ts`, `footer.ts`, `emailLink.ts`, `businessReplied.tsx`
  - `app/api/email/go/route.ts`
  - `lib/actions/messaging/sendMessage.ts` (the 366 hunk)
  - `lib/ops/weeklyKpis.ts`, `scripts/ops/weekly-kpis.ts`
  - `tests/business-replied-366.test.ts`, `tests/weekly-kpis.test.ts`, `tests/helpers/fakeService.ts`
- **Trimmed to the non-Shop part:**
  - `lib/notify/notifyJob.tsx`, `lib/email/templates/habit-alerts.tsx`, `components/admin/HabitEmailPreviews.tsx`, `lib/analytics/constants.ts`
  - `tests/notify-cron-365.test.ts`, `tests/habit-measure-369.test.ts`
- **New on main:**
  - `app/api/cron/notify/route.ts` (new post only)
  - the `vercel.ts` cron line
- **Changed for main:**
  - `lib/notify/kinds.ts` (labels, `shopOnly`)
  - `app/account/notifications/page.tsx`
  - `components/account/WeeklyEditCard.tsx`

## Founder Asks

- **Turn on habit emails on prod?**
  - Flag: `FEATURE_HABITS`.
  - First, approve the copy in `/admin/email-preview` and set `EMAIL_PREFS_SECRET` and `SENDER_POSTAL_ADDRESS` in Vercel.
  - The flag stays closed until then.
- **Migration on prod:**
  - Apply the SQL file with `supabase db query --linked` and log it under GATE-DATA. Never `db push`.
  - This is safe before the flip: the tables sit empty.

## Check

- Typecheck, lint and the full unit suite pass: 388 files, 7,481 tests, including the Title Case guard.
- No email was sent.
