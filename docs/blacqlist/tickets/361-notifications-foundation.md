# Ticket 361: Notifications Foundation, the opt-in switches every habit email needs

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged to `staging/shop`; brought to main by ticket 378 (2026-12-16)
**Depends on:** 165 (the receipt email switch, kept as is).
**Gates:** behind `FEATURE_HABITS` (closed everywhere by default). Needs `EMAIL_PREFS_SECRET` for any habit email to send. Built on `staging/shop`; ticket 378 brought it to main ahead of the Shop.
**Decision record:** founder, 2026-12-15: habit scope "Above + Weekly Edit"; opt-in through Settings plus calm prompts, nothing at sign-up; every habit email off by default; an on-site card only, no announcement email. Habit plan D5 (2026-12-14): alert emails capped at 2 a week. Plan: `docs/blacqlist/product/habit-plan.md`.

## Why

Every reminder in the habit plan (Weekly Edit, owner note, list alerts, back in stock, A Business Replied, reorder) needs the same three things first: a switch the member turned on, a log so nothing sends twice or too often, and an unsubscribe link that works in one click. This ticket builds those and sends nothing itself.

## Scope

- **Migration `20270107000000_notification_prefs.sql`:**
  - `notification_prefs`, one row per member. Switches `weekly_edit`, `owner_weekly`, `list_alerts`, `back_in_stock`, `business_replied`, `reorder`, all default false. `timezone` is checked against an IANA shape. RLS: a member reads, inserts and updates only their own row; no deletes; anon has nothing.
  - `notification_sends`: member, kind, ref, sent_at. Unique on (member, kind, ref). Service role only.
- **`lib/notify/`:**
  - `canSend` checks, in order: the habits flag, a working unsubscribe secret, the member's switch, then for alerts the cap of 2 in 7 days. New match, new post, back in stock and A Business Replied count toward the cap. The Weekly Edit, the owner note and reorder reminders don't. A failed read says no.
  - `claimSend` writes the `notification_sends` row before the send, so a cron that runs twice can't send twice.
  - `unsubscribeToken` is an HMAC of member and switch under `EMAIL_PREFS_SECRET`, same pattern as the file-scan callback. `listUnsubscribeHeaders` gives the RFC 8058 headers; `sendEmail` now takes optional `headers`.
- **Unsubscribe:** `/api/email/unsubscribe`. POST turns one switch off (one-click from the mail app, or the confirm page's button). GET never changes anything; it forwards to `/email/unsubscribe`, which shows a confirm button. No sign-in. Works with the flag off: leaving is always allowed. The page is open during coming-soon.
- **`/account/notifications`:** a switch per email, saved on change with the browser's time zone, plus the existing receipt switch. Owner-only switches show to owners. In the account menu under Account, and linked from Settings, only with the flag on.
- **Calm card:** "Get the Weekly Edit" with Turn It On and Not Now, on My Account under the greeting and on the empty Saved page. Shows only with the flag on and the Edit off. Not Now hides it on that device for 30 days.

Out: the Remind Me switch on lists (with the reorder reminder, B4), every sender and template (B4, B5).

## Tests

- `tests/migrations/notification-prefs.test.ts`: defaults, own-row RLS, no anon access, timezone check, unique sends, cascade on account delete.
- `tests/notify-361.test.ts`: tokens (valid, tampered, other member, odd input, no secret), the gate order and cap by kind, claim once, unsubscribe route (GET changes nothing, one-click POST with flag off, bad token, confirm page statuses), time zones, the menu item behind the flag.

## Default to confirm with the founder

Reorder reminders don't count toward the 2-a-week alert cap: the member set the day themselves.
