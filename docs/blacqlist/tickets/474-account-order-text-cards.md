# 474: My Account order and short text cards

**Founder, 23 Dec 2026:** "I don't like the order of sections. It doesn't feel like a natural interactive order." Picked "Find, Then Go" for the order and "Short Text Cards" for places with no photo.

## What was wrong

- Your Month, a look back, sat between the big find and the other finds.
- This Week Near You moved: beside the big find when no saved place had news, lower down when one did.
- A place with no photo got a tall, mostly empty card, and Pick Up tiles showed the name twice.
- These sections were built before the final style kit: 15px text, 6px corners, a gold button on white.

## What changed

**Member order:** greeting, Found for You (with Your Places, Updated beside it when there is news), More Finds, Your Interests, Pick Up Where You Left Off, This Week Near You, Plan Your Day, Your Month, Your Account. This replaces the 20 Dec pick that put Your Month above More Finds.

- This Week Near You stays in its spot. With no news, the big find takes the full width.
- Owners: the business half stays first, then finds, Plan Your Day, Your Month, Your Account. Owners have no This Week section, so the week can still sit beside their big find.
- New members (no city, no saves): no change.

**Short text cards:** with no photo a card is only as tall as its words: the reason, the name once, "Restaurants · Atlanta", then the actions. The logo shows when a claimed page has one. No logo means no empty box and no initials. Cards with a photo stay as they were.

**Style kit:** type steps, corners, focus rings and buttons on these sections match the rest of the signed-in pages. The loading page now has the light shapes of the page that follows.

No database change. Behind `FEATURE_ACCOUNT_REFRESH`, which is on in production, so it is live on merge.

## Checks

- Tests: `account-order-text-cards-474` (new), `account-members-c-409`, `account-your-month-413`, `account-refresh-look-408`.
- Full test suite, types, lint and production build: clean.
- Walked on staging data at 320, 390, 1024 and 1440 as a member with no saves, a member with saves, news and viewed places, and an owner. The order is right for each, nothing scrolls sideways, every button is 44px or taller, and no text is under 12px. Save, Been There, Change Interests and Hide This Card work. Test data was put back.

## Found and fixed on the walk

- **Photo cards:** the dark shade painted over the words, so they were nearly unreadable. It now sits between the photo and the words, on the big find and on an owner's cover card. This was already on the live site.
- **Save buttons** on the finds and starter places were 40px. They are now 44px.
- **The claim notice** now uses the kit's text size and corners.
- **More Finds** shows two across at 1024, four from 1280. Four at 1024 left room for about one word a line.

## Noticed, not changed

- None of the 779 published places in the top 12 cities has a cover photo, and 2 have a logo. Photos are what would change this page most.
