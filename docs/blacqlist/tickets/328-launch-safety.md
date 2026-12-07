# Ticket 328: Launch Safety

**Status:** Merged #478 2026-12-06. Migration `20261220000000_rate_limit_prune_daily_windows.sql` live on staging and prod 2026-12-06 (prod on the founder's "run the prod migrations"). Read back on both: 25 hours, SECURITY DEFINER, `search_path=public`, closed to anon and authenticated; the 15-minute cron unchanged and active.

## Why

On 2026-12-06 the founder asked for "one final review pass before the merge lockdown for any bugs, issues, or unexpected outcome", so that D0 (Tue 8 Dec) through D14 (Tue 22 Dec) goes smoothly. The review found five code problems worth fixing before the Mon 7 freeze. The founder picked "Both 328 + 329". The second became ticket 330 (titles and share tags), because 329 was already taken by The Collective spotlight.

## What Changes

| Problem | Effect at launch | Fix |
| --- | --- | --- |
| The prune job deletes rate-limit rows an hour after their window starts. pg_cron runs it every 15 minutes. | Every 24-hour limit resets each hour: anonymous Cue 40/day, the Guide 30/day, owner Cue 100/day, booking requests 3/day per email, message reports 10/day. One visitor can use up the visitors' share of the AI ceiling, and Cue then falls back for everyone. | Migration: keep rows for 25 hours (the longest window plus an hour). Only the function body changes; the cron and grants stay. |
| Five emails go out with `void sendEmail(...)` after the response, with nothing keeping the function alive: the welcome email, both claim emails, both verification-request emails. | Any of them can be dropped when the function stops. | Each send runs in `after()` from `next/server`, the pattern `lib/analytics/server.ts` already uses. |
| `/coming-soon` stays reachable after the flip: old links, `/join` with a bad code, the tester "Join the Waitlist" button. | The visitor sees "Launching soon" with no header, footer or link into the site. | `proxy.ts`: when `COMING_SOON_MODE` is not `true`, `/coming-soon` redirects to `/` (307, query dropped). With the gate on, nothing changes. |
| Forgot Password ignored the result of `resetPasswordForEmail` and always said "Check Your Inbox". | A rate limit, a failed captcha or a broken recovery email all looked like success. | Rate limit shows "Too many attempts. Wait a few minutes, then try again." (the sign-up sentence). Captcha shows the shared captcha message. A malformed address marks the email field. Anything else shows "We could not send the reset email right now…" and goes to Sentry. An unknown email still says "sent", because Supabase answers it with a success and sends nothing. |
| A repeated query key (`?location_type=a&location_type=b`, `?q=a&q=b`) reaches the page as an array. | `/discover`, `/discover/[city]` and `/search` called `.split` or `.trim` on it and showed the error screen. | `firstSearchValues` in `lib/listings/discover-params.ts` keeps the first value of each key; all five reads of `searchParams` call it. |

## Not in This Ticket

- **Supabase auth settings** (password reset template, redirect allow list, email cap) are dashboard settings, not code. They are tracked in the final-review plan as A1–A3 and need the founder's OK.
- **Titles and share tags** are ticket 330.

## Tests

- `tests/migrations/rate-limit-prune-daily-windows.test.ts`: the 25-hour prune, a daily limit staying spent after a prune, SECURITY DEFINER and grants, idempotent (needs local Postgres).
- `tests/no-unawaited-send-email.test.ts`: no `void sendEmail(` left in `app/` or `lib/`.
- `tests/coming-soon-gate.test.ts`: `/coming-soon` → `/` with the gate off, unchanged with it on.
- `tests/forgot-password-errors.test.ts`: the error mapping and the action.
- `tests/discover-repeated-keys.test.ts`: first value wins, and every page normalises its `searchParams`.

## Rollout

1. CI green on the PR.
2. Migration on staging, then read the function back.
3. Prod migration only on the founder's "run the prod migrations", then read back.
4. Merge before the Mon 7 freeze. Send the new last-known-good to Ops.

**Rollback:** revert the PR. The migration's DOWN block restores the 1-hour prune.
