# Ticket 372: Home Page Gets the Small Tour Prompt

**Status:** Merged #579 `d6ab6016`. Code only, no migration.

## Why

This is D5 from the friction review of 2026-12-15 (`docs/blacqlist/product/friction-review.md`). The founder said yes on 2026-12-16.

In the 30 days before the review, the tour was shown 148 times and closed 39 times. 28 of those closes came on the full-screen welcome. Most first visits land on the home page, so that is where the full welcome gets in the way most.

## What Changes

- **A first visit to `/` gets the small Take the Tour prompt**, the same one a first visit deeper in the site already gets. No full-screen welcome, and the page is never inert.
- **`/for-business` keeps the full welcome**, but only when it is the visitor's first page. A visitor who landed on `/` first and then opens For Business gets no second offer, because the prompt shows once.
- **Nothing else moves.** The menu link, the footer link and `?tour=home` still open the full welcome. The prompt's Take the Tour button opens it too.

This changes the first-visit rule in DR-013 (ticket 280): only For Business opens the welcome on its own now.

## Files

- `lib/site-tour/state.ts`: `decideOpening` opens the welcome only for a first landing at For Business.
- `tests/site-tour.test.ts`: `/` → prompt; For Business → welcome; For Business after a first landing at `/` → prompt.
- `e2e/site-tour.spec.ts`: new test, "a first visit to the home page gets the small prompt". The old home-welcome test now uses `/?tour=home`. `toQuestion` defaults to `/?tour=home`.

## Check

- Unit tests, typecheck and lint pass.
- The tour e2e skips in CI (flag off), so it was run locally against staging (ticket 339 recipe, never prod) on 2026-12-16: **36 of 37 passed**, including both new home tests.
- The 1 failure is already on `main` (`cc8214fe`, same error): "too little map … (DR-023)". After the phone turns to landscape on the map step, the ring has no light (`d=""`). It's not caused by this ticket; it needs its own look.
