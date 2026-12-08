# Ticket 334: Hero Monogram Column

**Status:** Open PR. Layout only, no copy change, no migration. Merge after the D0 watch closes (merge freeze), with the founder's OK.

## Why

On Tue 8 Dec the founder sent a screenshot of `/atlanta-ga/business/bomb-biscuit-co-atl` (no cover photo) on a wide screen and asked why the hero looks off centre.

The hero text and the nav sit in the page column (`max-w-7xl mx-auto px-5 md:px-8 lg:px-10`, 1280px). The monogram that ticket 232 moved to the right ("BB / Restaurants") did not: `ImageFallback` placed it against the whole hero at `md:pr-[8%]` of the screen. Up to 1280px wide the two agree. Wider than that, the text holds the column's left edge while the monogram moves toward the screen edge. At about 1708px it ended roughly 120px past the column, beyond where Sign Out ends in the nav, so the left had a gutter and the right did not.

The 232 e2e test only ran at 375, 768, 1024 and 1280, so it never saw it.

## What Changes

| Where | Change |
|---|---|
| `components/media/ImageFallback.tsx` | `aside` placement only: the node-network ground still fills the hero; the monogram now sits in an inner column identical to TemplateHero's text column, right-aligned with a `md:pr-[4%]` inset. The old `md:pr-[8%]` of the screen is gone. `center` (cards, tiles) unchanged; phones still hide the monogram. |
| `components/entity-page/templates/TemplateHero.tsx` | `data-hero-content` on the text column, for the test. No style change. |
| `e2e/listing-thin-page.spec.ts` | Widths 1600 and 1920 added. From 1280 up, the monogram's right edge must be inside the text column's right edge and within 25% of the column width from it. |
| `333-email-logo.md` + index | Status: Merged #482 `05fe8e0d` (folded into this PR). |

At 768, 1024 and 1280 the monogram lands within about 10px of where it was before (4% of the column against 8% of the screen).

## Left As Is

- The monogram stays vertically centred while the text sits at the bottom of the hero (232 design).
- The empty upper half of a no-cover hero is where a cover photo goes.
