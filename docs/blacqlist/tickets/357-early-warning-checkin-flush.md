# Ticket 357: Early-Warning Cron Sends Its Sentry Check-In Before It Ends

**Status:** DONE. Merged #504 `c2af8ef9` 2026-12-10, prod OK (23:00Z run 200 on the fixed build). Code only, no migration. The change is server-side and visitors don't see it.

## Why

On 10 Dec the founder saw a Sentry issue, "Cron failure: early-warning: A timeout check-in was detected". It was Regressed, with 245 events in 11 days, and the last successful check-in was at 08:00 UTC.

The cron itself was fine. Vercel logs show 16 runs, every hour from 07:00 to 22:00 UTC on 10 Dec, and every one returned 200.

The real fault is in how the run reports to Sentry:

- `Sentry.withMonitor` sends an "in progress" check-in when the run starts and an "ok" check-in when it ends.
- Both are sent in the background. The route never waited for them, and Vercel freezes the function as soon as the response is sent.
- The "ok" check-in was usually lost. Sentry saw a start with no end and logged a timeout, about 22 times a day.

An alarm that fires every hour gets ignored. If the cron really stopped, that alert would be lost in the noise.

## What Changes

- `app/api/cron/early-warning/route.ts` waits up to 2 seconds (`Sentry.flush(2000)`, in a `finally`) before responding. The "ok" check-in and any canary issues are sent before the function ends.
- It does this when the canary fails too, so the error check-in still arrives.
- A caller without the cron secret is still refused before the monitor runs, with no flush.

## Checks

- `tests/early-warning-296.test.ts` gains 3 tests:
  - the flush runs after the monitor finishes, with 2000 ms;
  - a run where the canary throws still flushes;
  - a refused caller does not flush.
- **After merge:**
  - the next hourly runs still return 200 in `vercel logs`;
  - the founder confirms in Sentry that check-ins show OK, then resolves the issue.
