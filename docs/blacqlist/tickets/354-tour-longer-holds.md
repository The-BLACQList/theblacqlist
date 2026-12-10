# Ticket 354: Tour Holds Each Card Longer

**Status:** Open PR. Code only, no migration. The tour is ON in prod (`FEATURE_SITE_TOUR`), so this reaches real visitors once merged.

## Why

The founder on 10 Dec, after 353 merged: "hold each frame a little longer before moving on."

Two of the tour's screens move on by themselves. Every other step waits for Next, or for an answer.

## What Changes

| Where | Change |
|---|---|
| `lib/site-tour/motion.ts` | `MOTION.opening` 1600 → **2400 ms** ("Welcome to The BLACQList", before the question). `MOTION.chapter` 1000 → **1600 ms** (each chapter card, before its first step). |
| `tests/site-tour.test.ts` | The two holds stay at least that long. |

**Unchanged:**
- The moves between screens. 339, 340 and 353 keep every move within 700 ms.
- A chapter card's Next button, which still moves on at once.
- Reduced motion gets the same longer holds; its moves are still instant cuts.
- Steps, which still wait for the visitor.

## Checks

- `npx tsc --noEmit`, eslint on the changed files, Vitest (site tour 72/72).
- `e2e/site-tour.spec.ts`, locally against staging data (Resend and Sentry keys blanked, Cue mocked, `FEATURE_COLLECTIVE_OPEN` on as in prod), Chromium, no retries: 36/36.

## Not Checked

- A real phone, Safari.
