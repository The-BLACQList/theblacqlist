# Ticket 456: The Menu Names the Business on Screen

**Phase:** V1.5 · **Priority:** P2 · **Status:** Merged #712 (`52a712ad`) 2026-12-23
**Depends on:** 252 (one signed-in menu), 253 (Business Home), 359 (Share Your Page links).
**Branch:** main, in one PR with 454 and 455.
**Gates:** None. No migration, no flag. Live on merge.
**Decision record:** founder, 2026-12-23: "fix these".

## Why

For an owner with more than one page, the menu could name one business beside another's Home, and its links went to the wrong one. The menu is not read again as you move around, so its idea of the chosen page went stale. Opening A, then B, then A left B as the remembered page.

## What Was Done

- The page on screen decides. Each Home tells the menu which business it drew.
- The page in the address is always remembered, not only when it differs from the first one.
- Another browser tab can't rename this tab's menu.
- Picking a page in the menu wins over the Share Your Page link that opened the Home, even after the link has left the address bar.
- An owner who has never picked still gets their newest page.

## Not Included

- Events and jobs are still listed in the switcher beside business pages.

## Done When

- The menu and the Home name the same business after switching, Back, and a Share Your Page link.
