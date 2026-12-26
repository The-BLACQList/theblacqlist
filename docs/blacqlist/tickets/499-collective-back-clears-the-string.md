# 499: Back Clears the String First

**Plan:** [Collective Tighten-Up](../product/collective-tighten-plan.md), a follow-up to 498.

## What changes

Behind `FEATURE_COLLECTIVE_TIGHTEN`, in full screen on a phone:

- **The first Back clears the lit string** and stays on the map. The next Back leaves, as today.
- Any number of steps or new picks still takes one Back to clear.
- Follow a Dollar works the same way: Back ends the trail first.
- Clearing with the X, Escape or the Demo and Live switch means the next Back leaves.
- The X at the top still leaves in one tap, even with a string lit.
- After a reload, or Back from a listing, no Back press is wasted.

Desktop and the map inside the page don't change.

## How

A lit string adds one history entry above the one full screen adds. Clearing the
string any other way steps back off that entry.

## Checks

- Pick, Back, Back at 390 and 320 wide, Demo and Live.
- Pick, step, pick again, then one Back.
- Follow a Dollar, then Back.
- X, Escape and the Demo and Live switch, then Back.
- Exit with a string lit, a reload, Back from a listing, and `?you=1`.
- The switch off: Back leaves full screen, as before.
