# Ticket 340: Tour Smooth Steps

**Status:** Merged #488 `5bfcbc4f` 2026-12-08. Code only, no migration. The tour is ON in prod (`FEATURE_SITE_TOUR`, since about 15:00 ET on 8 Dec), so this reaches real visitors once merged.

## Why

The founder on 8 Dec, after 339 merged: "I still see a jumping gap between slides of the tour instead of a smooth transition".

Frame-by-frame recordings of the 339 tour (every animation frame across each Next, at 1280×800 and 390×844) found three gaps:

- **Same page, step to step** (for example Start Free → Ready When You Are): the card eased out, the dim closed to a full dark sheet, the page glided in the dark, and then a new card slid in and the light opened. About 0.5 s with no card and no light.
- **Off a chapter card:** the chapter card faded, then the page visibly scrolled thousands of pixels (2,913 px at 1280×800) under the dim before the light opened.
- **Into a chapter card:** the scrim unmounted for a frame, so the page flashed bright.
- **Across pages, when the next page is slow** (The Collective → Start Free): the cover lifted after 700 ms with the page still at the top, then the page jumped to the lit part in view.

## What Changes

| Where | Change |
|---|---|
| `lib/site-tour/handoff.ts` (new) | `canHandOff`: a move keeps the card and the light up only between plain steps (or the end card) on the same page, both lit or both not. It never applies into or out of a chapter card, to the map or The Collective (fixed targets), or to Cue's steps. `travelAt` gives the light's progress from the page's real scroll, so the light can't run ahead of the glide; if the visitor cuts the glide short, it finishes on a 200 ms clock. `mix`/`mixBox` blend the two boxes. |
| `components/site-tour/SiteTour.tsx` | **Hand-off:** the card stays and only its words change (110 ms out, 280 ms in). The scrim stays open and the light and ring travel from the last target to the next as the page glides. |
| | **Off a chapter card (or the question):** an opaque cover, painted like the chapter card, holds while the page is placed. It lifts (320 ms) once the step is lit, so the visitor never sees the page scroll. |
| | **Into a chapter card:** the scrim stays mounted for every item and draws fully dark behind the full card, so nothing flashes. |
| | **Across pages:** after 700 ms the card comes up over the cover, as before. The cover now holds a slow page until its part is found (at most 2 s, `MOTION.coverHold`). Before, it lifted at 700 ms onto the top of the page, which then jumped to the lit part (2,885 px on /for-business). If the 2 s pass first, the page glides to the part instead of jumping. The Collective still shows its own opening. |
| | Reduced motion and Cue work as in 339. |
| `components/site-tour/parts.tsx` | A new step's words ease in again while the card stays. The nodes stay too, so focus on the title survives (Cue's answer scrolls into view only when focus is in the card). |
| `app/globals.css` | Cover painted like the chapter card's gradient, with eased fades in and out. Word out/in keyframes. The card ignores clicks while its words change. All motion stays inside `prefers-reduced-motion: no-preference`. |
| `lib/site-tour/motion.ts` | `MOTION.swap` 140 ms (the words' 110 ms fade-out finishes inside it); `MOTION.coverHold` 2 s. |
| `tests/site-tour.test.ts` | Hand-off rules, `mix`/`mixBox`, and `travelAt` following the scroll, with the clock as the fallback. |
| `e2e/site-tour.spec.ts` | Records every frame. **Start Free → Ready:** the card stays at full opacity, the scrim stays open and the ring stays drawn on every frame. **Keep It Current → The Collective → Start Free:** every frame is dark (chapter card, cover or scrim), and while any of the page shows it does not scroll. The old code fails this: the page showed at the top, then jumped 2,885 px. |
| `docs/blacqlist/tickets/339-…` + index | Status: Merged #487 `d3ae25e2`. |

## Checks

- `npx tsc --noEmit`, eslint on the changed files, Vitest 7,090 passed (site tour 70/70).
- `e2e/site-tour.spec.ts`, locally against staging data (Resend and Sentry keys blanked, Cue mocked, `FEATURE_COLLECTIVE_OPEN` on as in prod), Chromium, no retries: 34/34.
- Frame recordings after the change:
  - Owner path at 1280×800 and 390×844: 0 bright frames, and 0 frames with a card but no light.
  - The Start Free → Ready hand-off: the card stays at opacity 1 while the page glides 2,913 → 344 px (phone 4,618 → 330), and the ring's top holds steady near 71–87 px.
  - Shopper path: page crossings fade through the dark, and the card comes up over the cover, which then lifts onto the lit page.

## Not Checked

- A real phone, Safari (WebKit is not installed locally).
- When the words change, the card's height can change, so a bar or sheet's top edge can move. Accepted as is.
