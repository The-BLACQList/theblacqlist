# Ticket 337: Home Showcase Caption

**Status:** Merged #486 `b24a69aa` 2026-12-08 (founder "merge now", in the freeze). Copy only, no migration.

## Why

The founder on 8 Dec (D0), about the line under the page carousel on the home page: "Real pages on the platform right now: menus, services, portfolios, event tickets, reviews, and verification, for every kind of Black enterprise. Swipe, use the arrows, or arrow keys. Remove this line."

## What Changes

| Where | Change |
|---|---|
| `components/home/MicrositeShowcase.tsx` | The caption paragraph under `ShowcaseCarousel` is removed. The carousel, its arrows, swipe and arrow-key support are unchanged. |
| `docs/blacqlist/tickets/336-collective-feed.md` + index | Status: Merged #485 `7ca5ae04` (standing order: fold into the next real PR). |

No test referenced the caption text. The mockup `docs/blacqlist/design/mockups/home-options.html` still shows it and is left as a record.

## Checks

- `npx tsc --noEmit`, eslint on the changed file, `npx vitest run`.
- Preview: the home page section ends at the carousel, no gap left behind.
