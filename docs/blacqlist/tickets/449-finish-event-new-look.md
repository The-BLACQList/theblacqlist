# Ticket 449: Finish Your Page and Add an Event in the New Look

**Phase:** V1.5 · **Priority:** P2 · **Status:** Merged #699 (`08fd0d30`) 2026-12-22
**Depends on:** 417 (New-Look Kit), 423 (Owner Page Tools).
**Branch:** main.
**Gates:** none. No migration, no new flag. Live on merge.
**Decision record:** founder, 2026-12-22: "pass, remove the old look code", then "Move to new look" for these two pages.

## Why

These were the last two owner pages in the old look. While they used it, the shared sections had to keep both looks. Moving them lets 450 and 451 remove the old code.

## What Was Done

- Both pages: cool ground, the kit's `PageHeader`, same words as before.
- `ItemWriteHelp` and `LivePagePreview` carry the new look only. They also show on public business pages (the owner's reply box), Add Business and Add a Job. The rest of those pages is unchanged.
- **Hours:** the time boxes were too narrow and hid AM and PM. They are wider, sit on their own line on phones and stack under 360px.
- **44px targets:** hours, year founded, link type, logo buttons, the draft boxes and the Try Again link for services.
- The hours and field fixes also show in the dashboard page editor, which uses the same sections.
- The Title Case guard gets 30 seconds. It reads the whole repo and passed 5 seconds in CI once.

## Done When

- No sideways scroll, no text under 12px and no target under 44px at 320, 390, 1024 and 1440.
- Saving, sending for review and creating an event draft still work.
- The founder has checked both pages on a Preview.
