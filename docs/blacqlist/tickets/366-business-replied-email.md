# Ticket 366: A Business Replied

**Phase:** V1.5 · **Priority:** P1 · **Status:** In progress, `staging/shop`
**Depends on:** 361 (switches, claims, unsubscribe), 365 (habit email layout, footer, local clock).
**Gates:** behind `FEATURE_HABITS`. Sends nothing without `EMAIL_PREFS_SECRET` and `SENDER_POSTAL_ADDRESS`. Copy needs the founder's GATE-COMMS OK in `/admin/email-preview` before the flag goes on. Ships to `staging/shop` and reaches production with the Shop.
**Decision record:** habit plan D2 and D5 (founder 2026-12-14); founder 2026-12-15: every habit email off by default. Plan: `docs/blacqlist/product/habit-plan.md`, B4.

## Why

A customer who messages a business often leaves before the answer comes. One email when the business replies brings them back to the chat while it is warm.

## Scope

- **Hook:** `sendMessageAction` (`lib/actions/messaging/sendMessage.ts`). When the sender is the owner and the habits flag is on, `after()` runs `notifyBusinessReplied` once the message is saved and the response has gone. A failure only logs; the reply itself never waits or fails on it.
- **Sender:** `lib/notify/businessReplied.tsx`.
  - Reads the customer's switch first and stops there when it is off, which is the common case.
  - No postal address, listing or email address: nothing is claimed or sent.
  - Claims `business_replied` with ref `conv:{conversation}:{local date}` (customer's saved time zone, else Eastern). So a busy chat sends one email a day at most, and it counts toward the 2-in-7-days alert cap.
  - Sends with one-click `List-Unsubscribe` headers and the habit footer.
- **Email** (`BusinessRepliedEmail` in `lib/email/templates/habit-alerts.tsx`): subject "{Business} Replied to Your Message", button Read the Reply, linked to the thread with `utm_campaign=business_replied`. The message text is not in the email.
- **Preview:** added to Habit Emails on `/admin/email-preview`.

## Tests

- `tests/business-replied-366.test.ts`: one email, claimed first, with the local-day ref, headers, tagged link and postal footer; switch off stops after one read; no postal address or email address claims nothing; a held claim (capped, sent today, flag off) sends nothing; the hook runs for owner replies only, behind the flag, after the message is saved.

## Defaults to confirm with the founder

- The email goes right away, at any hour, not held for 8:00 like the list alerts: a reply is time-sensitive.
- The message text stays on the site; the email names the business only.
