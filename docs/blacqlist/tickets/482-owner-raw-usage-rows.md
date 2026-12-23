# 482: Page owners can't read raw usage rows

**Founder, 23 Dec 2026:** "fix this gap".

## The gap

A database rule from May 2026 let a signed-in page owner read whole `analytics_events` rows for their own page through the API: the visitor's account id, session id, hashed IP address, browser and referrer. No screen showed them. Privacy section 2 says owners see totals.

## What changed

- **`lib/analytics/listingEvents.ts`** counts one page's own events on the server. It returns a number, never a row. Every caller checks ownership first.
- **Now counted that way:** Insights, Business Home, the owner view of My Account, the weekly owner email, the "shared your page" check, and the numbers given to the writing help.
- **`20270118000000_analytics_events_owner_read_removed.sql`** drops the rule.
- **Not changed:** the rule that lets a person see their own visits (`/account/activity`, Recently Viewed).

## Release order

1. Deploy the code.
2. Run the migration on production, with the founder's OK.

**Done 23 Dec 2026:** code live first (#729 `b72c688f`), then the migration on production. Only the own-visits rule is left there. Staging still has the old rule: run it there once `staging/shop` has this code.

Going back to a deployment older than this ticket: run the down plan in the migration first, or owners see 0.

## Checks

- `tests/owner-raw-usage-482.test.ts`, `tests/account-surfaces.test.ts`.
- Staging, signed in as a page owner, before and after the rule is dropped: same totals, and no raw rows from other people's visits.
