# Ticket 420: Signed-In Refresh, Member Settings, Notifications and Messages

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 418.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

Settings and Messages use the Settings and Forms template and the Inbox template.

## Scope

1. Settings, Notifications and Messages Settings move to `FormSection`: hints under labels, Optional marks, one error style, switches with `role="switch"`.
2. Messages and the thread use the Inbox template. The fixed first column stacks on phone (T03). Link names start with their visible words (W02).
3. The composer field gets the programmatic name "Message" (v3 note d).

## Build Rules

From the plan's numbered rules: 13, 16–19, 25–31.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-420-…` covers phone and desktop.
