# Ticket 296: Early Warning Before Launch

**Status:** Merged #435 `f45b0bf` 2026-11-29, live in production. Migration `20261209000000_ops_read_counts.sql` applied on staging and production 2026-11-29, with an ops read key and a count proof on each. Firewall rule live (v6). Sentry alerts set up by the founder 2026-11-30 (as built: monitoring plan, Section 1). 24-hour done check passed 2026-12-01: the `early-warning` cron ran 24 of 24 hours in production (11-30 20:00 UTC to 12-01 19:00 UTC), every run 200, no error logs, and the founder saw nothing new in Sentry. Closed 2026-12-01.

## Why

On 2026-11-29 the founder asked Operations to "detect and pre-empt issues before users really have a chance to complain". Ops sent Software six asks, due before the D-1 GO (`operations-department/ventures/theblacqlist/03_operations/early-warning/SOFTWARE_BRIEF_2026-11-29.md`).

The post-flip watch was half-blind:

- Two of the three Sentry Uptime monitors (`/`, `/api/health`) have been getting 429s from Vercel Bot Protection since 21 Oct.
- The one alert rule (≥5 errors in 5 minutes) only sends email.

## What Changed

| Ask | Where                                                                      | Change                                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2   | `lib/health/flowChecks.ts`, `app/api/health/flows/route.ts`                | New public `GET /api/health/flows`, which checks five flows in-process (details below). It answers 200 when all pass and 503 when any fails, and each failed check raises its own Sentry issue `Flow check failed: <check>`. One result is reused for 60 seconds, so hitting the URL repeatedly can't load the database or Stripe. `?force=<check>` fails one check on purpose; it is ignored in production. |
| 3   | `lib/health/canary.ts`, `app/api/cron/early-warning/route.ts`, `vercel.ts` | New hourly cron that runs inside the Sentry cron monitor `early-warning`. A missed hour is its own alert. Thresholds are in the code comment (listed below).                                                                                                                                                                                                                                                 |
| 5   | `supabase/migrations/20261209000000_ops_read_counts.sql`                   | A count-only read path for Ops: the anon key plus an `x-ops-read-key` header. It shows `id` and the one filter column only, and never uses the service-role key. Only a SHA-256 hash of the key is stored.                                                                                                                                                                                                   |
| 6   | `docs/blacqlist/qa/post-launch-monitoring-plan.md`                         | Slack `#incidents` is gone. Alerts go to email (VIP on the phone). Section 1 now lists the alerts and the 2 uptime monitors as set up on 2026-11-30.                                                                                                                                                                                                                                                                                            |

**The five checks (ask 2):**

- **search:** the same `searchListings` that `/api/search` uses returns at least one result.
- **listing:** the listing page's loader returns that listing.
- **signIn:** Supabase Auth reports healthy.
- **checkout:** the checkout route answers a signed-out caller without a 5xx, and the Starter monthly price is active in Stripe.
- **claim:** the tester free-month route answers a signed-out caller without a 5xx.

They run inside the app because a fetch from the function to theblacqlist.com goes through Bot Protection and gets a 429. None of them writes anything.

**Canary thresholds (ask 3):** each one raises its own Sentry issue (warning).

- 0 sign-ups in 2 hours while 50 or more visitors (distinct page-view sessions) came. This rule is skipped while `COMING_SOON_MODE` is on.
- 3 or more `problem_reports` with status `new` in the last hour.
- 1 or more unresolved `failed_webhooks` in the last hour.

**Ops count call (ask 5):**

```
curl -sI "$SUPABASE_URL/rest/v1/problem_reports?select=id&status=eq.new" \
  -H "apikey: $SUPABASE_ANON_KEY" \
  -H "x-ops-read-key: $BVOS_SUPABASE_OPS_READ_KEY" \
  -H "Prefer: count=exact"   # read Content-Range: 0-0/<count>
```

- The same call works for `stripe_events_processed?select=id&event_type=eq.invoice.payment_failed` and `failed_webhooks?select=id&resolved_at=is.null`.
- `select=id` is required. A `select=*` is refused, because anon may only read `id` and the filter column.
- Without the header, or with a wrong one, the count is 0.

**Tests:** `tests/early-warning-296.test.ts` has 17 tests. They cover each check's pass and fail, the forced failure, `?force` ignored in production, the 60-second reuse, the canary thresholds, and the cron refusing without the secret and running inside the monitor.

## Local Run (2026-11-29, against staging, reads only)

| Check                                            | Result                                                                                                                 |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health/flows`                          | 200: search 968 results, listing loaded, auth healthy, checkout answered 401 and the price is live, claim answered 404 |
| `GET /api/health/flows?force=listing`            | 503, `failed: ["listing"]`, the other four pass                                                                        |
| `GET /api/cron/early-warning` without the secret | 401                                                                                                                    |
| `GET /api/cron/early-warning` with the secret    | 200, nothing tripped, all counts 0                                                                                     |

Sentry was off locally (no DSN), so this run raised no Sentry event. A Sentry event is proven on Production after the merge, by the founder (see below).

## Founder Steps (in order)

1. **Staging migration (GATE-DATA):**
   - I apply the migration to staging and add a staging key hash.
   - The key goes in a file only Ops' shell reads; its value is never printed.
   - I file one test problem report, read it back as a count of 1 or more through the key, check a call without the key still counts 0, then delete the row.
2. **Firewall, before the merge:** add `/api/health`, `/api/health/flows` and `/api/cron/early-warning` to the exact-path Bot Protection bypass, the same kind of rule as `/api/health/supabase` (2026-10-21). This is done through the API on the founder's OK. Adding it first is harmless (the paths just 404 until the merge) and means the first hourly run already gets through.
3. **Merge (GATE-DEPLOY).**
4. **Production migration (GATE-DATA),** plus a production key hash, the same way as staging.
5. **Sentry (founder, in the Sentry UI):** done 2026-11-30. The `/api/health` monitor was repointed to `/api/health/flows` (there was no `/` monitor). One issue alert covers new, escalating and regressed issues, plus a cron monitor and two metric monitors. Sentry has no phone app, so alerts arrive as VIP email. As built: monitoring plan, Section 1.
6. **Done check:** both uptime monitors green for 24 hours, and the `early-warning` monitor shows hourly check-ins.

## Left As Is

- **Sentry Uptime on a real page:** a page path like `/` stays behind Bot Protection. A user-agent bypass would be spoofable, so `/api/health/flows` checks the page loaders instead. A crash inside the page's render still raises a normal Sentry issue, which the "new issue" rule sends to the phone.
- **Alerts on Preview:** crons and uptime monitors run on Production only.
- **Existing crons** (`expiry`, `embeddings`, `featured`) aren't wrapped in Sentry cron monitors yet. That is post-launch.
