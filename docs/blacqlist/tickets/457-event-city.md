# Ticket 457: Events Owners Add Belong to a City

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #714 (`a87bdf32`) 2026-12-23
**Depends on:** 380 (home cities), 414 (Plan Your Day), 454 (event times).
**Branch:** main.
**Gates:** None. No migration, no flag. Live on merge.
**Decision record:** founder, 2026-12-23: "yes, fix it".

## Why

Plan Your Day and This Week look events up by city. An event an owner added kept its city only as typed words, so it showed in neither.

## What Was Done

- `lib/events/eventCity.ts` turns the typed city and state into one of our cities, by the rule a member's home uses: the same name first, else the nearest city within 60 miles. An event in Decatur, GA belongs to Atlanta.
- It knows short names (NYC, DC, Philly), New York's boroughs, and a state typed in the city box ("Decatur, GA").
- The state has to agree. Columbus, GA is never matched to another Columbus.
- A neighborhood or township the place list doesn't know is placed by the venue's map point, when a city and state were both typed.
- Adding an event sets its city. Editing the event moves it, and switching to online clears it.
- An event keeps the city it has when its city wasn't changed, or when a read fails.
- Both forms say "People find events by city, so add both."

## What People See

- The event's page still shows the city as typed. Cards show the city it belongs to.
- The page's address starts with the city instead of "online". Old links still open.

## Not Included

- An event more than 60 miles from every city we are in has no city. It still shows in Discover.
- No change to saved events: the live site had no events on 2026-12-23.

## Done When

- An event added in Chicago shows in Chicago's Plan Your Day and This Week.
- An event in Decatur, GA shows in Atlanta's.
- Changing the city moves it, and switching to online takes it out.
