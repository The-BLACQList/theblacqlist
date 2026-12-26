# 494: Cooler Light

**Plan:** [Collective Tighten-Up](../product/collective-tighten-plan.md), pick 1A.

**Founder, 25 Dec 2026:** The Collective is "too bright and hot," especially on a phone.

## What changes

Behind `FEATURE_COLLECTIVE_TIGHTEN`, which this ticket adds:

- Lines that cross no longer add up to white. The brightest one wins, so a bundle keeps its family color.
- Lines start soft where many meet at one point.
- The moving light is gentler. Same speed and same width on every line.
- Resting lines carry a little more of their own color, now that they can't pile up.

Dashed lines for receipts in review look the same as today.

## Checks

- Switch off: same shaders, same light levels as today.
- Near-white pixels at 390×664, before and after: floor, Whole Tower, pick and the in-page preview.
- No black patches or flicker (ticket 267).
