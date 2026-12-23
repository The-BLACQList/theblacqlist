# Ticket 454: Event Times in the Event's Own Time Zone

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #712 (`52a712ad`) 2026-12-23
**Depends on:** 453 (Photos, Video and Ticket Sales on Events), 414 and 470 (Plan Your Day).
**Branch:** main, in one PR with 455 and 456.
**Gates:** None. No migration: `listing_details_event.timezone` already exists. No flag. Live on merge.
**Decision record:** founder, 2026-12-23: "fix these".

## Why

An owner typed 7:00 PM and the site saved 7:00 PM on the server's clock. The event page printed it back correctly, but anything that compared it with a real clock was hours off: Add to Calendar, Plan Your Day, and whether the event is over.

## What Was Done

- **Time Zone on both event forms.** It follows the event's state until the owner picks one.
- **Times are saved as the real moment** in that zone, daylight saving included.
- **Every place that shows an event time** uses the event's zone: the event page, cards, the business page, the owner's Events list, This Week, and Plan Your Day.
- **Plan Your Day** keeps an event on the date of the place it is held.
- `lib/events/eventZone.ts` holds all of it. `lib/events/localInput.ts` is gone.

## Not Included

- Events saved before this have no zone and are read as Eastern. Production had none when this was written; check again before the merge.

## Done When

- An event typed as 7:00 PM in Chicago shows 7:00 PM everywhere, and lands at 7:00 PM Central in a calendar.
- Editing and saving an event does not move its time.
