# Ticket 388: Your Places, Updated (My Account Round 2)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged (#611 `3a12821b`)
**Depends on:** 382 (Since You Last Came: the news and the visit window), 385/386 (the For You page).
**Gates:** `FEATURE_ACCOUNT_FOR_YOU`, on top of `FEATURE_ACCOUNT_HOME`; members only. It is on in Preview and off in Production until the founder says yes. No migration.
**Decision record:** founder, 2026-12-16, My Account visual workshop (https://claude.ai/artifact/TEQgeEpuGkTaZFA8zbhQ5K): Direction B, Magazine Rows, wide cards.

## Why

Saved places and their news sat in two blocks: Since You Last Came (a list) and Recently Saved (three tiles). One row of the member's own places, with the news on the card, is the reason to come back: "the places I like have something new".

## Scope

- **`lib/account/yourPlaces.ts` (pure):** `composeYourPlaces(saved, items, label)`.
  - Each saved place gets its newest news since the last visit: a post, a deal or an event (label New Post, New Deal, New Event).
  - Places with news lead, newest news first; the rest follow, newest save first.
  - New Near You items are left out: those places are not saved (the picks carry New in {City}).
  - A place shows once; the row holds 10.
  - Returns `updated` (places with news) for the greeting chip in 389.
- **`lib/account/yourPlacesData.ts`:** the newest 12 saves with their listings, plus Since You Last Came, with the member's own session. A saved place with news that was saved longer ago is read by id so it still leads. Never throws.
- **`components/account/forYou/YourPlaces.tsx`:**
  - Heading **Your Places, Updated**, a note ("2 places have news · Since Mon, Dec 14", or "No news since you last came. It shows up here first."), and **All Saved (n)**.
  - A swipe row (`CardCarousel`) of 3:2 cards: photo, gold label, name, then the news title or the category and city.
  - The card opens the news when there is news, else the place page.
  - Nothing saved: **Start Your List** ("Save places you want to try. Their posts, deals and events show up here.") with **Discover Businesses**.
- **`components/account/forYou/YourPlacesIsland.tsx`:** its own Suspense island; it moves the visit window on after the response (`bumpVisit`), so the render shows the window it read.
- **Page (`forYou` branch only):** Your Places after Tune Your Picks. Since You Last Came and Recently Saved are retired there; Pick Up Where You Left Off stays (NotesIsland with `member={false}`: no second Since read, no second visit bump). Owners and the flag-off page are unchanged.

## Out of Scope

- The greeting chips, the resume strip restyle, Because You Looked at, the week row and the tiles: 389.

## Next

389: The For You Page (the light greeting and chips, Pick Up Where You Left Off, Because You Looked at, This Week Near You as a row, the tiles, the final order).

## Tests

- `tests/account-your-places-388.test.ts`: order (news first, newest first, then save order), one label per place, New Near You left out, once per place and the cap, an old save with news still leads; the row's labels, links and note; Start Your List; the page order, the retired blocks and the one visit bump.
