# Ticket 394: Fill Card on Every Page Type

**Phase:** V1.5 · **Priority:** P1 · **Status:** PR open
**Depends on:** 392.
**Gates:** behind `FEATURE_FILL_FROM_SITE`, same as 392. No migration.
**Found:** 2026-12-17, setting up the 392 Preview walk.

## Problem

392 showed the Fill card only on `business` and `creator` pages. The import itself works on every type, so restaurant, creative, professional, vendor and service pages saw only the slim bar.

## Scope

- `importDoors` in `components/listings/finish/FillCard.tsx`: the card shows on every page type except `job` and `event`.

## Tests

- `tests/fill-card-392.test.ts`: restaurant, creative, professional, vendor and service_provider get the card; job and event don't.
