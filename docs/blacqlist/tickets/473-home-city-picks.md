# 473: Suggestions follow the home city

**Founder, 23 Dec 2026:** "My city is atlanta, but none of my suggestions are". Picked "Home City First": other cities show only when the home city runs out.

## What was wrong

- Found for You read the 60 most-saved places nationwide in a member's categories, and only then looked at the city. Few Atlanta places are in that 60.
- The weekly shuffle then mixed the home city in with the rest, so any city could lead.
- Recommended for You had the same nationwide limit (36).

## What changed

- The home city's places are read on their own, beside the nationwide read.
- All five picks, the big one included, come from the home city across every reason. Another city is used only for the spots the home city cannot fill.
- The order of reasons, the limit of three personal picks, and "same all week" stay.
- A place in another city names its state: "Washington, DC". It is never called "Popular in" the member's city.
- Recommended for You lists the home city first.
- Plan Your Day and the planner use the same picks, so they follow.
- No home city: as before.

This week's picks change once, when this goes live. Your Month still shows one row a week, and a Been There stamp stays with its own place.

## Checks

- Tests: `account-picks-385`, `account-picks-data-385`, `recommend-362`, `account-members-c-409`, `account-your-month-413`.
- Read-only check on live data, 23 Dec 2026: 779 published places, 177 in Atlanta. An Atlanta member with any one interest, over 5 weeks and 3 members (345 runs), gets 5 of 5 Atlanta picks every time. Before: 3.2 of 5 on average.
- The same check for all 13 cities with places, Food & Dining: always five picks, home city first.
- Not walked in a browser: no layout change.

## Noticed, not changed

- No published place in Atlanta has a cover photo, so the picks show without one. Ticket 474 changes how those cards look.
