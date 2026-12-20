# Ticket 433: Tune Your Picks Stays Past 3, Then a Change Row

**Phase:** V1.5 · **Priority:** P1 · **Status:** Built, PR open, waiting for the founder's OK
**Depends on:** 387 (Tune Your Picks), 389, 408.
**Branch:** main.
**Gates:** none. No migration, no new flag. This is a fix to live pages: `FEATURE_ACCOUNT_FOR_YOU` and `FEATURE_ACCOUNT_REFRESH` are both on in prod.
**Decision record:** founder, 2026-12-20, "Shrink to a Change row".

## Why

On the Preview, the founder reported that My Account says "Pick 3 or more", but the block disappears as soon as they pick 3.

- **The cause:** each tap calls `setInterestsAction`, which calls `supabase.auth.updateUser`. That call writes the auth cookies inside a server action, so Next redraws the page. Both member homes rendered `TuneChips` only while `interests.length < TUNE_UNTIL`. At 3 the redraw unmounted the block mid-tap, so "or more" was impossible.
- **A second gap:** Tune is the only place a member can change interests after onboarding. Once a member had 3, they could never change them.

## Founder Pick

**Shrink to a Change row.**

- The block stays open while the member taps.
- On a later visit with 3 or more interests, it is one row: **Your Interests**, "Food & Dining, Beauty & Grooming +2", and a **Change** button.
- Change opens the chips again. **Done** closes them.

## What Was Done

- `ForYouHome` and `RefreshMemberHome` render `<div id="tune-picks"><TuneChips initial={interests} /></div>` at every count, in the same place. The save's redraw no longer unmounts the block, so its client state survives.
- `TuneChips` has an `open` state that starts open below 3.
  - **Closed:** the Your Interests row, made by `interestSummary()` (the first two labels, then "+N"). The Change button has `aria-expanded="false"`.
  - **Open:** today's block. The counter reads "N of 3 Picked" below 3 and "N Picked" at 3 or more. "Saved… See Your New Picks" shows after a change once 3 or more are picked.
  - When the block was opened from Change, a Done button (`aria-controls="tune-chips"`) closes it.
  - Focus goes to the first chip on Change, and back to Change on Done.
- The save, roll-back and error code is unchanged. `setInterestsAction` is unchanged.

## Tests

- `tests/account-tune-picks-387.test.ts`:
  - the Change row at 3 or more;
  - `interestSummary` (+2, two labels, none);
  - the source rules for `open`, the counter and Done;
  - both homes render Tune with no count guard.
- tsc clean, eslint clean, full vitest 423 files / 8130 tests passing.

## Walk (Local, Staging Data, 2026-12-20)

`qa/walk-433-2026-12-20` with the staging member account (a city set for the run, then put back). **ALL PASS.**

- 2 picked: the full block, "2 of 3 Picked".
- 3rd tap: the block stays, "3 Picked", See Your New Picks shows.
- 4th tap: "4 Picked".
- Reload: the row reads "Food & Dining, Beauty & Grooming +2", no chips, Change closed.
- Closed and open at 320, 390 and 1440: no sideways scroll, nothing under 12px, targets of 44px or more.
- Change: the chips open and focus is on the first chip.
- Tap one off, then Done: the row reads "+1" and focus is back on Change.
- The account's interests and city were restored afterwards.
