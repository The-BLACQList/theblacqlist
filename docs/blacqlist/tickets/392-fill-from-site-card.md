# Ticket 392: Fill Your Page From Your Website (Card for Claimers)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Planned
**Depends on:** 390 (events).
**Gates:** new flag `FEATURE_FILL_FROM_SITE` (`fillFromSite` in `lib/env.ts`); on in Preview, off in Production until the founder says yes. No migration.
**Decision record:** founder, 2026-12-17, website import workshop: Direction B, Import for Claimers.

## Why

Most owners claim a page we built. On the edit page the import is a slim bar below four other blocks, likely below the fold on a phone.

## Scope

- **The card** (`components/listings/finish/FillCard.tsx`), above the strength meter on the edit page when the flag is on:
  - **Fill Your Page From Your Website**
  - "Your page is {n}% done. Paste your link and we'll fill in the rest. You pick what stays."
  - **Fill In My Page** opens today's import sheet (`ImportFlow`), with the page's website filled in when it has one. **Not Now** hides the card.
- **Show rules:** the card shows until the owner saves an import or taps Not Now (remembered per page in this browser). Today's slim bar stays in its place either way, so the import is never gone.
- **Finish page** (`/add-business/finish/[listingId]`): the same card when the draft didn't use step 0. Confirm the edit-page read accepts the draft's owner first.
- **`?fill=1`:** opens the import sheet on load, flag on or off (the 393 email link).
- **Split** `SiteImport.tsx` into the shared sheet and two triggers (the bar, the card). No new import logic.
- **Events** (390): shown, started, skipped (Not Now) with `surface: 'edit' | 'finish'`.

## Tests

- Flag on: the card sits above the meter; flag off: only the bar.
- Not Now hides the card and keeps the bar.
- `?fill=1` opens the sheet.
