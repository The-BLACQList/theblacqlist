# 496: String Stays On

**Plan:** [Collective Tighten-Up](../product/collective-tighten-plan.md), pick 2A.

**Founder, 25 Dec 2026:** It's "difficult to navigate and follow a highlighted string through the levels."

## What changes

Behind `FEATURE_COLLECTIVE_TIGHTEN`, this replaces one rule from ticket 329. A pick now **stays lit** when you ride to another floor, turn, pinch or open Whole Tower.

It clears when you:

- tap the X,
- tap the same business again,
- pick another business,
- press Escape.

Tapping empty space keeps it. Taps favor businesses on the string, so a near miss doesn't jump off it.

## Checks

- Unit tests for each way a pick stays and each way it clears.
- By finger and by mouse: ride, turn, pinch, Whole Tower and back.
- Switch off: ticket 329's rule, unchanged.
