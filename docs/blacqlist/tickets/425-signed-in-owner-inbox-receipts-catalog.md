# Ticket 425: Signed-In Refresh, Owner Messages, Receipts, Products and Services

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 420, 423.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

These pages reuse the Inbox, List and Forms templates.

## Scope

1. Messages reuse 420's Inbox.
2. Receipts use `ListRow`.
3. Products and Services list and editor pages use `DataTable` or `ListRow`, and `FormSection`. The raw status at `dashboard/services/page.tsx:171` becomes a `StatusPill`.
4. Edit Product uses "Sold By" for the place picker, an Optional mark, hints under labels, a checklist that says Done or Missing, and More Options as a disclosure (U14, W04, W05).

## Build Rules

From the plan's numbered rules: 18, 19, 25–31, 35.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-425-…` covers phone and desktop.
