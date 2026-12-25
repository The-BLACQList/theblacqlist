# 497: Step Along the String

**Plan:** [Collective Tighten-Up](../product/collective-tighten-plan.md), pick 2A.

## What changes

Behind `FEATURE_COLLECTIVE_TIGHTEN`, with a pick:

- **Up and Down** buttons, in thumb reach, name the next business on the string. Tapping one rides there.
- **More than one business on a floor:** the button gives the count, and you can step through them.
- **Ends are said plainly:** String Starts Here and String Ends Here.
- **The floor list marks the string's floors**, with a count where there is more than one. Tapping a marked floor goes to the string's business there.
- **Whole String** pulls back to show every floor at once. Back to Stop returns.
- **Tapping a business that isn't on the string** asks first: Follow This String.
- **Follow a Dollar** uses the same Up and Down. Once you step by hand, it stops moving on its own.
- The camera frames each stop, and the way to the next, in the part of the screen the card leaves free.

## Rules

- Steps go up or down one floor, never sideways.
- Live shows only the steps it has. With no line, there are no buttons.
- Shoppers are one stop, as a group.

## Checks

- Unit tests: string order by floor, no sideways steps, Live with one line and with none, a floor with several businesses, and going back the way you came.
- Names never cut off or doubled at a stop or in Whole String.
- VoiceOver reads the business each button goes to.
- With reduced motion, each step is a cut, not a ride.
