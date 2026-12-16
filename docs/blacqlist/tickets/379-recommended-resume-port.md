# Ticket 379: Recommended and Pick Up Where You Left Off Come to Main (H2)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #597 `5dffe6ab` 2026-12-16
**Depends on:** 362, 363 (merged on `staging/shop`), 378.
**Gates:** behind the new flag `FEATURE_ACCOUNT_HOME`. It is not in `CLOSED_BY_DEFAULT`, so it is on in Preview (for the founder's look) and off in Production until the founder says yes. It sends no email.
**Decision record:** founder, 2026-12-16 (My Account workshop). Plan: `docs/blacqlist/product/account-home-plan.md`, ticket H2.

## What Comes Over

**1. Recommended for You (362), whole**
- Cherry-picked from ec139fe5.
- The interests picked at sign-up join saved categories, and home-city businesses come first.
- A member with interests but no saves gets suggestions instead of the empty state.
- Changed for main: the gate is `accountHome`, not `habits`. Flag off, Recommended works as before.

**2. Pick Up Where You Left Off (363), non-Shop part**
- `lib/account/resume.ts`: only the last viewed row. "Back to {Business}": the newest published business viewed in the last 14 days that the member has not saved and does not own.
- `components/account/ResumeCard.tsx`: as on `staging/shop`. It adds "Finish Adding Your Business" when this browser holds an Add Your Business draft with a name in it.
- On My Account under the greeting, behind `accountHome`. Hidden when there is nothing to pick up. H6 moves it into its final spot.

## Stays on `staging/shop`

- The Shop list row ("Shop Your List") and the seller's draft product row of 363.
- H8 adds them back to `resume.ts` with their `shop` and `sell` options and tests.

## New Flag

- `accountHome` → `FEATURE_ACCOUNT_HOME` in `lib/env.ts` and `.env.example`.
- H3 to H6 build on it.

## Tests

- `tests/recommend-362.test.ts` (from 362).
- `tests/resume-363.test.ts`, trimmed: saved and owned pages skipped, no Shop reads, a failed read drops the row, empty gives nothing, the local draft counts only with a name.

## Founder Ask

- **Turn on the new My Account page on prod?** Flag `FEATURE_ACCOUNT_HOME`. Asked once, after the H6 preview.
