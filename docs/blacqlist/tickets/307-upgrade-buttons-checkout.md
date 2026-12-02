# Ticket 307: Upgrade Buttons Reach Checkout

**Status:** Merged #452 (`d21291f`) 2026-12-02, founder "merge #451 and #452". Prod deploy success; `/api/health` and `/api/health/flows` 200. Code only, no migration.

## Why

The Starter, Growth and Premium buttons on `/pricing` and `/for-business` linked to `/sign-in?next=/dashboard/upgrade`.

- Signed out, that worked: sign in, then land on the upgrade page.
- Signed in, it didn't. `proxy.ts` sends anyone already signed in away from `/sign-in` to `/account` and drops `next`. An owner who clicked a paid plan landed on their account page and never saw checkout.

Found in the pre-launch check, 2026-12-02. Owners who want to pay are the people this must work for.

## What Changed

| Where | Change |
| --- | --- |
| `app/(public)/pricing/PricingPlans.tsx` | Paid buttons link to `/dashboard/upgrade` (new `PAID_PLAN_HREF`). Signed out, `proxy.ts` already redirects `/dashboard/*` to `/sign-in?next=/dashboard/upgrade`, so that path is unchanged. Used by both `/pricing` and `/for-business`. |

Signed in without any business page: `requireOwner()` sends them to `/account`, the same place they went before.

**Tests:** `tests/upgrade-buttons-checkout.test.ts` (5 tests):

- the paid link is `/dashboard/upgrade` and never goes through `/sign-in`;
- signed out, the proxy sends `/dashboard/upgrade` to sign-in with `next=/dashboard/upgrade`;
- signed in, the proxy lets `/dashboard/upgrade` through;
- signed in, `/sign-in?next=…` still goes to `/account` (why the old link failed).

The link tests fail on the old code. Also run: `plan-job-lines`, `for-business-copy`, `coming-soon-gate` (42/42).

## Left As Is

- `proxy.ts` still drops `next` when a signed-in visitor opens `/sign-in`. Honouring it needs the safe-`next` check from ticket 305; not needed once no link sends signed-in people through sign-in.
