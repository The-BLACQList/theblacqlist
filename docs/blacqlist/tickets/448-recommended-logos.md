# Ticket 448: Logos on Recommended for You

**Phase:** V1.5 · **Priority:** P2 · **Status:** Merged #698 (`ceaebd7d`) 2026-12-22, founder "ok 448"
**Depends on:** 419 (Signed-In Member Lists), 185 (the logo rule).
**Branch:** main.
**Gates:** none. No migration, no new flag. The new look is on in prod, so this is live on merge.
**Decision record:** founder, 2026-12-22: "The Recommended for you page businesses should include the business logo if there is one to be had." Then "Show logos on file".

## Why

Recommended for You listed each business by name only, even when its owner had added a logo.

## What Was Done

- Each row shows the business's logo to the left of its name: 56px, 8px corners, white, a thin line, the whole logo fitted inside.
- `entityLogo()` (`lib/listings/logo.ts`) decides, as on the live page: only a claimed page shows a logo.
- A business with no logo keeps a name-only row. There is no empty box and no initials (DR-002).
- Recently Viewed uses the same rows (`PlaceRows`), so it shows logos too.
- The logo is decorative (`alt=""`), because the name is beside it in the same link.

## Good to Know

On 2026-12-22, 2 of 779 published businesses in prod had a logo. More rows fill in as owners add theirs. Collecting logos from business websites was offered and not picked.

## Done When

- A claimed page with a logo shows it on both pages; one without, or an unclaimed page with a stored logo, shows none.
- No sideways scroll at 320, 390 and 1440, and each row stays one link.
