# The BLACQList: Collective Tighten-Up

**Status:** Planned. Written 2026-12-25.
**Source:** `main` at aeeaa4bb, measured on phones with sample data.
**Goal:** Someone on a phone can open The Collective, pick a business, follow its string to the last floor and back, and leave, without losing the string or needing instructions.
**Flag:** `FEATURE_COLLECTIVE_TIGHTEN` (`collectiveTighten` in `lib/env.ts`), added by 494. Default rule: on in Preview, off in Production until the founder says yes. With it off, The Collective looks and works exactly as it does today.
**Tickets:** 494–498, built in that order.
**Target:** live before Tuesday 5 January 2027, when The Collective week starts on Instagram. If the phone version hasn't passed by then, today's version stays.

---

## What the Founder Said

> "The collective, especially on mobile, is too bright and hot and difficult to navigate and follow a highlighted string through the levels. I like the majority of it and it works, we just want to tighten up the experience."

> "Let's make sure the mobile works very well because that will be how most people engage."

This is a tighten-up, not a redesign.

## Founder Picks (2026-12-25)

Board: https://claude.ai/artifact/AP1gK4mu2q3biNu3vJHwK2 (after the Creative and Brand checks). It is the build reference.

| # | Question | Pick |
|---|---|---|
| 1 | How cool? | **A. Cooler.** Softer lines that never burn to white. Only a picked string stands out. |
| 2 | How do you follow a string? | **A. Step Buttons.** The string stays lit. Up and Down buttons name the next business, and the floor list marks the string's floors. |
| 3 | How much room for the map? | **A. Slim Card.** One line at the top and a short card at the bottom, with details one tap away. |

**One earlier rule changes.** Ticket 329 let go of a pick when you swiped to another floor, zoomed out or opened Whole Tower. Now a pick stays lit through all three. It clears on the X, on tapping the same business again, or on picking another one.

---

## Where We Start

Measured at 390×664, an iPhone with Safari's bars showing, on sample data.

| | Today | The board's version |
|---|---|---|
| Near-white pixels, Whole Tower | 2.48% | 0.10% |
| Average light on a floor (0–255) | 36 | 26 |
| Height left for the map with a pick | 61% | 75% |
| Height left during Follow a Dollar | 34–40% | 65–71% |

- One swipe drops the pick.
- A pick shows one of its string's businesses. Nothing says who is above or below.
- During Follow a Dollar, every other dot stays bright and unrelated names cover the trail.
- Demo and Live, the card's X and End Trail's X are smaller than 44px.

---

## Build Order

| Ticket | Title | In one line |
|---|---|---|
| 494 | Cooler Light | The switch, softer lines and no burning to white |
| 495 | Quiet Surroundings | Everything off the string dims, in Follow a Dollar too |
| 496 | String Stays On | Swiping, turning and zooming keep the pick |
| 497 | Step Along the String | Up, Down, floor marks and Whole String |
| 498 | Room for the Map | One line at the top, the slim card, and the final phone checks |

One pull request each, all behind the switch. Each merge waits for the founder. Turning the switch on in production is a separate yes, after the founder's own iPhone check in Safari and from Instagram.

---

## What Stays

The glass tower, the inside camera, the current line style, family colors and wedges, pink gaps, gold stars, round icons, the dark page, today's phone gestures and today's desktop movement.

## Rules

1. **Nothing hints at amounts.** Every line keeps the same width and speed.
2. **Shoppers are one group.** Never a person, never a number of people.
3. **Live never invents a step.** Live has shopper lines only today, so a string there is Shoppers to one business. Up and Down show only the steps that exist.
4. **Sample data is always labeled**, in every layout.
5. **A string never moves sideways.** Each step goes up or down one floor.
6. **No flicker.** The iPhone fixes from ticket 267 hold: no unclamped `pow` in a shader.

## The Phone Gate

All of these pass before the switch goes on.

- The goal above, walked at 390×664, 320×568, 375×553, 430×932 and 844×390, on Demo and on Live.
- Near-white pixels clearly under today's in every view. Map height with a pick clearly over today's.
- Every control has a 44px tap area. Nothing sits under the notch, the home bar or Safari's toolbar.
- Frame rate no worse than today. No flicker or black patches.
- VoiceOver names the Up and Down stops. Reduced motion and Explore as a List still work.
- Desktop: same movement, and every key still works.
- The founder's own iPhone: "Can you follow one string top to bottom, easily?"

## Undo

Set `FEATURE_COLLECTIVE_TIGHTEN` to false and redeploy. No database change.
