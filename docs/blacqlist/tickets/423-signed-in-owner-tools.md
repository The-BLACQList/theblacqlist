# Ticket 423: Signed-In Refresh, Owner Page Tools

**Phase:** V1.5 · **Priority:** P1 · **Status:** In review, PR #676 (flag off in prod; waits founder OK)
**Depends on:** 418.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

17 page tools repeat the same header, form and save bar.

## Scope

1. A `ToolPage` wrapper: `PageHeader`, back link, `FormSection` body and one Primary save.
2. Every tool moves into it: Edit, Events, Special Hours, Posts and the rest.
3. Special Hours: "Name for This Day" is marked Optional, and under about 360px the time gets its own line (U13).
4. Copy: "Apply Each Day", not "Your Usual Hours Apply Every Day".

## Build Rules

From the plan's numbered rules: 11, 14, 15, 25–31, 33.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-423-…` covers phone and desktop.

## As Built (2026-12-21)

All of it is behind `FEATURE_SIGNED_IN_REFRESH`. With the flag off, every tool renders exactly as on main: the pages branch on the flag, and shared managers only gain `look-new:` classes, which do nothing while `data-look` isn't `new`.

**The frame**

- `components/signed-in/owner/ToolPage.tsx`: PageHeader with a back link to the editor under the page's name, one h1, and the body. While the page isn't Live, a note says what won't show until it is, with Finish Your Page.
- The editor uses `EditHeader.tsx`: back to My Pages, the page name, a StatusPill (Live, In Review, Draft) and the kind or city, with Share and View Live Page (or Preview) as Secondary. Its sections keep their own saves (rule 11).

**Tools on the frame (14 routes)**

| Route | New look |
| --- | --- |
| `edit` | `EditHeader`; sections, Page Strength, More Below and Publish off gold, targets 44px |
| `events` | `EventsTool.tsx`: New Event the one Primary; Upcoming on ListRow with a StatusPill; Past Events fold; plan, limit and load notes on Notice |
| `events/new` | ToolPage "New Event", back to Events |
| `special-hours` | `SpecialHoursTool.tsx` on board v3: Coming Up card, empty state, one form, "Name for This Day · Optional" with its hint, times stack under 360px (U13), one Primary |
| `posts`, `team`, `credentials`, `documents`, `highlights`, `bookings`, `locations`, `media`, `offerings` | ToolPage with today's manager inside |
| `verification` | "Get Verified" (test-bound), the state as a Notice, How It Works card, the upload form |

`analytics` goes with 424. `ai-suggestions` and the page root only redirect. `posted` is jobs-only (jobs are off at launch): its gold is off, its layout is today's.

**Inside each tool:** about 180 class strings across 60 manager and editor files gained `look-new:` overrides: gold fills go to ink, gold tints to Inset, gold borders to Edge, buttons and fields to 44px, 10–11px text to 12px. The Live Page Preview keeps the public page's gold buttons, since it copies the public page.

**Copy:** "Apply Each Day" has no line to replace. The banned "Your Usual Hours Apply Every Day" was never in the code, and the board v3 empty state ("No Special Hours Yet") covers it. The empty state says "from 30 days before", because the page shows days 31 days ahead.

**Tests**

- `tests/signed-in-owner-tools-423.test.ts` (29): every tool branches on the flag and uses the frame; "Get Verified" and "Happening Now" kept; the new files have no gold, no em dash, no bare BLACQList and nothing under 12px; ToolPage's back link, one h1 and not-live note; Special Hours' Optional label, hint, U13 stack, one Primary, no banned line, Coming Up rows; Events' empty state, pill (never the raw word) and locked note.
- Full vitest: 433 files passed, 47 skipped (8,406 tests). `tsc --noEmit --incremental false`: 0 errors. eslint clean on touched files.

**Walk** (`qa/walk-423-2026-12-21`, local `next dev` on staging data)

- Accounts: Filled `e2e-owner@test.local` (Live business), Mixed `saved-lists-test@…` (Live business, In Review job). The empty account has no pages, so no tool route exists for it.
- Flag on, 320 / 390 / 1440, every tool route: 94 checks pass. data-look new, tool-page frame, one h1, no sideways scroll, nothing under 12px, targets 44px or more (Page Strength segments count by height; each has a same-target chip), no gold at rest by computed colour, no raw status word, one Primary outside the editor.
- Special Hours end to end at 320: U13 stack, Optional label, empty submit focuses the summary, add closed, Edit focuses the date, edit to 10:00 AM to 2:00 PM, Remove This Day. The one row it added is gone.
- Flag off: all 29 account × route HTML snapshots match `origin/main` (with `look-new:` classes stripped).
- Staging analytics counts and Special Hours rows match before and after.
