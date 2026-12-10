# Ticket 353: Tour Opening Hands to the Question

**Status:** Open PR. Code only, no migration. The tour is ON in prod (`FEATURE_SITE_TOUR`), so this reaches real visitors once merged.

## Why

The founder on 10 Dec: "On The tour experience on The BLACQList, there's still a skip/stutter between the welcome slide and the 'Do you own a Black-owned business?' slide. We need to smooth this out".

340 smoothed step to step, chapter cards and page crossings, but its frame recordings started at the question. The opening ("Welcome to The BLACQList") to the question was still a hard cut: one component swapped for another in one frame. Frame-by-frame recordings found four causes:

- **The page flashed through.** The question mounted as a new full screen and replayed its 200 ms fade-in from 0, so for a frame the page showed bright, then faded back under the dark (every screen size).
- **The words vanished.** "Welcome to The BLACQList" had no ease-out.
- **The background changed look in one step.** Opaque dark gradient to 88% dark with a 16 px blur, and the blur layer was only created at the cut.
- **The gold mark jumped.** It sits centred down the screen on the opening and near the top on the question, and it restarted its rise. One-frame jump: 60 px on a laptop, 195 px on a phone (390×844), 432 px on a tablet (820×1180).

## What Changes

| Where | Change |
|---|---|
| `components/site-tour/parts.tsx` | `SiteTourIntro` replaces the opening title card and `SiteTourWelcome`: one screen that stays mounted from the opening to the question. The question's glass (88% + blur, solid on phones) is there from the first frame, under the opening's dark, which fades off it. The gold mark is one node that glides to its new place (FLIP with `el.animate`, 420 ms); only the words change. Same dialog, title id, focus and answer buttons. |
| `components/site-tour/SiteTour.tsx` | At 1.6 s the opening's words ease out (180 ms), then the question comes in: the dark fades, the mark glides, the question's words rise. **Back to the question** (from the first step) now eases the card out under the dim and puts the question up at once, instead of unmounting the dim and fading the question up from nothing (an older flash, same kind). Reduced motion stays one cut. |
| `app/globals.css` | The intro's two layers, sizes kept at 900 px, 600 px and short screens. The words' fade-out is 140 ms so it finishes inside the 180 ms timer. Leaving a full screen, only its words go; its dark stays up. All motion inside `prefers-reduced-motion: no-preference`. |
| `lib/site-tour/motion.ts` | `MOTION.introTurn` 420 ms. |
| `tests/site-tour.test.ts` | `introTurn` is longer than the words' ease-out, and the two together stay inside 700 ms. |
| `e2e/site-tour.spec.ts` | Records every frame. **Opening → question:** the page is never more than the question's glass shows (≥ 0.87 hidden), the mark is fully seen on every frame and moves at most 30 px a frame while it travels, and the opening's words are out before the question comes. **Back → question:** never below 0.87 hidden. |

## Before and After (frame recordings, local, staging data)

| | Before | After |
|---|---|---|
| Least the page is hidden, opening → question | 0 (one bright frame, then a 120 ms fade back) | 0.88 laptop, tablet, /for-business; 0.998 phone |
| Frames where the page shows past the glass | several, every size | 0 |
| Mark's biggest move in one frame | 60 px laptop, 195 px phone, 432 px tablet | 8 px laptop, 24 px phone, 50 px tablet (a 420 ms glide) |
| Frames with no mark or no words | yes, at the cut | 0 |
| The opening's words | gone in one frame | ease to 0 before the question |
| Back from Ask Cue to the question | dim gone, page bare, question fades up from 0 | card eases out under the dim, question up at once, never below 0.88 |
| Where the question settles | laptop 112,176; phone 24,128; tablet 134,128 | the same |

The "Take the Tour" prompt entry (from /about) also stays at 0.88 or darker throughout.

## Checks

- `npx tsc --noEmit`, eslint on the changed files, Vitest (7,176 passed).
- `e2e/site-tour.spec.ts`, locally against staging data (Resend and Sentry keys blanked, Cue mocked, `FEATURE_COLLECTIVE_OPEN` on as in prod), Chromium, no retries: 36/36. The two new tests also passed 3 runs in a row.
- The two new tests fail on the old code: both catch a frame with the page bare (0 hidden) as the question comes in.

## Not Checked

- A real phone, Safari (WebKit is not installed locally).
- Back from a chapter card to the question was not re-recorded (same Back path as Ask Cue).
