# 470: Plan Your Day keeps going after coffee

**Founder, 22 Dec 2026:** "yes" (to fixing the Daytime window that stopped after one coffee).

## What was wrong

- After each stop, Build My Day looked only for a place that starts within 45 minutes. Before 11 AM that meant a shop, museum, class or general place. If none fit, it ended the day, even with lunch open at 11:30.
- With nothing open at From, the day came back empty for the same reason.
- With no home area set, the places can come from several cities. The day could start at a coffee in one city with every other place in another, too far to add. This is what the test site showed.
- Found on the way: a stop planned for after a Busy time could be shown before it, such as lunch at 10 AM.

## What changed

- When nothing fits right away, the builder looks later, a quarter hour at a time, asking what each time calls for.
- Free time between stops is two hours at most, the limit dinner already had. A day with no stops yet can start at any time in the window.
- With no start point known, a day of one stop or none is built again for each area, and the fullest one is kept. It never drops a saved place, a saved event or a place the member asked for.
- A stop planned for after Busy keeps its time.
- No change to Just One Stop's choices, the page, saved plans or the database. `lib/account/dayPlanner.ts` only.

## Checks

- Tests: `account-day-planner-414`, 10 added.
- Before the area step, old and new builders compared on 20,000 made-up days: none outside the window, over a Busy time, or missing a saved event it had before. 3,730 days gained stops, 4 lost some (an earlier first stop left later places too far away), Evening days never gained or lost any.

## Known limits

- With more than two hours until the next place that fits, the day still ends there.
- A single saved place in a city with nothing else near it still gives a one-stop day.
