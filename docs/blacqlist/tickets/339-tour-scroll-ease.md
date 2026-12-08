# Ticket 339: Tour Scroll and Ease

**Status:** Merged #487 `d3ae25e2` (8 Dec, founder "merge"). Code only, no migration. Follow-up: [340](340-tour-smooth-steps.md).

## Why

The founder on 8 Dec: "smooth out the tour experience by making sure the relevant/active part of the tour page is visible in the viewport with going through the tour, and add a bit if ease in and out of each step for a bit of grace".

Before this ticket:

- The scroll for a step was worked out 60 ms after the card mounted, from the card's on-screen top while it was still sliding in (and, beside the page on a computer, from the card's top rather than the window's bottom).
- Nothing looked again once the light was on. If the page moved under a lit step (a late photo, a taller caption, a phone turned sideways), the lit part could end up off screen. Measured: after a one-screen shift on /for-business at 1280×800, the light sat 1,122 px down with the caption at 518 px.
- Between steps the dim came down and went back up, so the page flashed bright. The light popped open at full size, and the old card vanished at once.
- The glide was one ease-out curve of 600 ms for any distance, and kept going if the visitor scrolled.

## What Changes

| Where | Change |
|---|---|
| `lib/site-tour/motion.ts` | `glideTo` eases in and out (cubic), lasts 360–700 ms by distance (`glideMs`), clamps to the page (`scrollLimit`) and stops the moment the visitor uses the wheel, touch or a scroll key. `MOTION.scroll` → `scrollMin`/`scrollMax`; `MOTION.out` 180 ms. |
| `components/site-tour/SiteTour.tsx` | `scrollToShow` puts the lit part between the header and where the caption comes to rest (bar or sheet: window bottom minus the card's height; beside the page: the window bottom), for both steps and Cue's answer. |
| | A lit step checks every 250 ms that its part is still in view, and glides back when it is 24 px or more out on two reads in a row. It stops for good on that step once the visitor scrolls themselves. Fixed steps (map, The Collective) and Cue steps are left alone. |
| | Next, Back and a chapter card moving on: the card (or the chapter card's words) eases out (180 ms) before the next one starts; clicks during that time do nothing. Quiet moves (Cue's own) and reduced motion skip it. |
| | The dim stays up between steps (one full dark sheet until the next part is found), so the page no longer flashes. |
| `components/site-tour/parts.tsx`, `app/globals.css` | A veil over each opening fades away as the light opens (340 ms) and back as it closes (180 ms); the ring fades with it. The card slides in on a softer curve (380 ms) and eases out (180 ms). All motion stays inside `prefers-reduced-motion: no-preference`. |
| `tests/site-tour.test.ts` | `easeInOut` and `glideMs` contracts. |
| `e2e/site-tour.spec.ts` | Every lit step of both paths is in view at 1280×800, 390×844, 1366×620 and 375×667; a page shift brings the light back; a visitor's scroll is left alone. `next()` waits for the heading to change, as the old card now eases out first (the phone shopper test uses it too). |
| `docs/blacqlist/tickets/337-…`, `338-…` + index | Status: Merged #486 `b24a69aa` (standing order: fold into the next real PR). |

## Checks

- `npx tsc --noEmit`, eslint on the changed files, Vitest site tour 63/63.
- `e2e/site-tour.spec.ts` locally against staging data (Resend and Sentry keys blanked, Cue mocked), Chromium, no retries: 32/32.
- The page-shift test fails on the old code (light at 1,122 px, caption at 518 px) and passes on the new.

## Not Checked

- A real phone, Safari (WebKit is not installed locally).
- The tour Preview (`feat/280-site-tour`) does not have this change.
