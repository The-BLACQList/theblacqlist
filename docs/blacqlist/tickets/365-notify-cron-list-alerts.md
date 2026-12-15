# Ticket 365: The Hourly Notify Cron, Reorder Reminders and List Alerts

**Phase:** V1.5 · **Priority:** P1 · **Status:** In progress, `staging/shop`
**Depends on:** 361 (switches, claims, unsubscribe), 364 (Remind Me, `stock_events`, the snapshots).
**Gates:** behind `FEATURE_HABITS`. Sends nothing without `EMAIL_PREFS_SECRET` and `SENDER_POSTAL_ADDRESS`. New posts also need `FEATURE_HAPPENING_NOW`. Copy needs the founder's GATE-COMMS OK in `/admin/email-preview` before the flag goes on. Ships to `staging/shop` and reaches production with the Shop.
**Decision record:** founder, 2026-12-15: habit scope "Above + Weekly Edit"; every habit email off by default. Habit plan D5 (2026-12-14): alerts capped at 2 a week. Plan: `docs/blacqlist/product/habit-plan.md`, B4.

## Why

364 records what changed on a member's lists. This sends the emails a member asked for about it, at a sane hour, and never twice.

## Scope

- **`/api/cron/notify`**, hourly at :20 (`vercel.ts`). `refuseUnauthorizedCron`, then the flag. The job is `lib/notify/notifyJob.tsx`.
- **Reorder reminder** (switch Reorder Reminders): a list with Remind Me on, on its repeat day, 7:00 to 9:59 local. Once a day per list. Not capped: the member picked the day.
- **Capped alerts**, 8:00 to 20:59 local, at most one per member per run, under the 2-in-7-days cap from 361. In order:
  - **Back in Stock** (switch Back in Stock): an open `stock_events` row for a seller item the member picked on a list, and the item can be bought now. Once per event. Events close after a day.
  - **New on Your List** (switch New on Your Lists): a list matches items no visit, shop or earlier alert showed. Names up to 3. Once a day per list; then `alert_snapshot` takes in what was told, so an item is never emailed twice.
  - **A new post** (same switch): a live post started in the last day, from a business the member saved, as the page shows it under its plan's cap. Once per post.
- **Every send** is claimed first (`claimSend`), carries `List-Unsubscribe` one-click headers for its own switch, and a footer naming the switch, an unsubscribe link, Manage Your Emails and the postal address. Links carry `utm_source=email&utm_medium=habit&utm_campaign={kind}` for B6.
- **Time zone:** the one saved from the browser, else Eastern (`America/New_York`).
- **`SENDER_POSTAL_ADDRESS`**: new setting, same value as the launch emails. In `.env.example` and the env checklist.
- **Previews:** Habit Emails on `/admin/email-preview` with sample words.
- A run sends at most 300 and reads at most 2,000 members; the rest go next hour.

Out: A Business Replied (366), the Weekly Edit and owner note (B5).

## Tests

- `tests/notify-cron-365.test.ts`: local clock across zones; no read or send without the flag, secret or address; reorder only on the day, in the morning, with the switch, and with one-click headers; back in stock first and one alert a run; restocks the member can't buy or didn't pick are skipped; waking hours; a held claim tries the next; capped sends nothing and moves nothing; New on Your List names the item and marks it told; posts from the last day under the plan cap, only to members who saved the business, none with Happening Now off; day-old events close; no address, no claim.

## Defaults to confirm with the founder

- Alerts wait for 8:00 local; reminders start at 7:00.
- New posts from saved businesses ride on the New on Your Lists switch, as its hint says.
