# Ticket 369: Habit Measures and Weekly Meaningfully Active Users

**Phase:** V1.5 · **Priority:** P2 · **Status:** In progress, `staging/shop`
**Depends on:** 236 (weekly KPIs), 364 (Saved Lists), 365 (habit emails), 218 (Shop My List).
**Gates:** the events record whenever the code is live. The email link counter only sees links in habit emails, which need `FEATURE_HABITS`. Ships to `staging/shop` and reaches production with the Shop.
**Decision record:** founder, 2026-12-15: habit scope "Above + Weekly Edit", which includes the WMAU KPI. Plan: `docs/blacqlist/product/habit-plan.md`, B6.

## Why

The habit features need one number that says whether members come back to do something real, not just visit. Weekly Meaningfully Active Users counts that.

## Scope

- **Three server-only events** (`lib/analytics/constants.ts`, `SERVER_ONLY_EVENTS`), so a browser can't send them:
  - `saved_list_used`: a saved list shopped or sent to the cart (`lib/analytics/habits.ts`, from the list `shop` and `cart` routes, after a success). It carries the list id, never the list's text.
  - `shop_my_list_used`: a Shop My List run (`app/api/cue/list/route.ts`, after the request is stored). No list text, no store.
  - `email_link_opened`: a link in a habit email was followed, with the kind of email.
- **`/api/email/go`**: every habit email link (`habitLink` in `lib/notify/footer.ts`) passes through it. It records the open, with the member when they are signed in, then sends them on with a 303. It only lands on a path on this site (`safePath`, `lib/notify/emailLink.ts`); anything else goes to the home page.
- **WMAU** in `lib/ops/weeklyKpis.ts` and `scripts/ops/weekly-kpis.ts`: a new `wmau` column. It is the number of distinct members, testers and team left out, with at least one of these that week:
  - a save they kept (from `save_toggled`);
  - a receipt sent (`receipt_uploads`);
  - a message sent (`messages`, owners and customers both);
  - a saved list used or a Shop My List run.
  A failed read of any of those sources marks the column unknown, never zero.

## Known Limits

- List use counts from the Shop launch. Earlier weeks count the rest.
- Email open counts are rough: some mail scanners follow every link.

## Tests

- `tests/habit-measure-369.test.ts`:
  - `safePath` keeps site paths and refuses off-site, protocol-relative, backslash, spaced and long ones;
  - the route lands on the page, counts the open with or without a session, and counts nothing for an unknown kind;
  - `habitLink` round trips through the route;
  - the three events are server-only, and the list routes record after a success;
  - WMAU counts each member once a week across every action, leaves out testers and anonymous rows, and is unknown when a source fails.
- `tests/weekly-kpis.test.ts`: the spoil table covers the new column.
