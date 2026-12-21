# Ticket 418: Signed-In Refresh, the Shell

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged (founder OK 2026-12-20)
**Depends on:** 417.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

Today the phone stacks two dark bars (116px) and the grounds differ: warm #F2F0EE on account and business, #F5F5F7 on admin, and #F4F4F7 inside the My Account home.

## Scope

1. `SignedInFrame` sets `data-look="new"` when the flag is on, and the ground becomes #F4F4F7 (F3). The My Account home then has one ground.
2. One 56px phone bar holds the page name with an ellipsis, and the drawer opens from it (Q6, S12). The bar keeps the title where an h1 exists (U15: keep).
3. The rail keeps its live look: Jost caps, gold group name and dot, chevron, no counts in Empty. Group order, `aria-expanded` and `Close Menu` stay.
4. Page headers use `PageHeader`.

## Build Rules

From the plan's numbered rules: 6, 8, 15, 16, 17, 32.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-418-…` covers phone and desktop.

## As Built (2026-12-20)

- **Frame.** `SignedInFrame` reads the flag on the server, sets `data-look="new"` and swaps the ground to #F4F4F7 with `look-new:`. With the flag off, the markup is unchanged.
- **One phone bar.** `NavRail` takes an optional `oneBar` (title, search, site group). With it, the rail's phone bar becomes the fixed top bar (56px, 64px from 768). It holds the gold mark (The BLACQList Home), the page name (16px, ellipsis, not a heading), Search and Menu, each 44px or more. Below lg, a CSS `:has()` rule in `globals.css` hides the site header only while that bar is on the page. Desktop keeps the site header and the rail. `scroll-padding-top` is the bar plus 8px (rule 15).
- **Page name.** `barPageName` uses the menu item that matches the path (Saved, Claims, Insights, Events…). On Overview, Home and unlisted pages it says where you are (My Account, My Business).
- **Site links.** The site header's links (Home, Discover, Map, The Collective, For Business) are on the phone only inside the drawer, so they join it as a last group, "The BLACQList", which starts closed. This is a build call and is not drawn on board v3.
- **Search.** The bar uses `HeaderSearch` (Cue when `aiAssistant` is on), the same as the site header.
- **Admin** keeps its own bar until 426.
- **PageHeader** is adopted page by page in 419+. 418 changes no page bodies.
- **U15 settled, keep** (founder, 2026-12-20): the bar keeps the page name even where the page has its own h1. It stays at the top as you scroll, so it still says where you are.
- **Walk:** `qa/walk-418-2026-12-20` (local, staging data). Flag on: ALL PASS at 320, 390, 768 and 1440 for member and owner. Flag off: ALL PASS, with today's 56+60 bars, the warm ground and no `data-look`.
