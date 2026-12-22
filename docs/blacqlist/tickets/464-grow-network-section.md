# Ticket 464: Grow Your Network on My Account

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 463.
**Branch:** main.
**Gates:** GATE-DATA. A migration (`partner_hides`), applied to production before the merge.
**Flag:** `FEATURE_GROW_NETWORK`, inside `FEATURE_ACCOUNT_REFRESH`.
**Decision record:** founder, 2026-12-22, Grow Your Network ([plan](../product/grow-your-network-plan.md)): B, Need Tabs, plus picks 2–6. Board: https://claude.ai/artifact/WZCBCZLpcCUCbuCCpVb8xP

## Why

This is where owners see their picks: on the page they already open, with the reason on every card.

## Scope

1. **The section on owner /account,** between Then, When You Have Time and Found for You. Heading Grow Your Network. Under it: "{n} businesses picked for {Page}. Nobody pays to be here." and a How We Pick link.
2. **Need tabs** (`role="tablist"`, 44px): Supplies, Business Help, Places to Sell, Partners Nearby. Only tabs with picks show. On a phone they scroll sideways with an edge fade.
3. **The card,** as board v2: name, role line, Save bookmark, the reason with a pin, then the actions. Claimed places get View Page and Let's Talk (466). Places with no owner get View Page and Get in Touch (467). Hide sits at the right.
4. **See All {n}** opens `/account/recommended?tab=business`. That page gets a **For Your Business** tab, next to today's list, with the four groups and See All per group. Members without a page never see the tab.
5. **Save** uses the normal save. **Hide** writes to a new `partner_hides` table (the owner's page, the hidden place). Both show a toast with Undo for 10 seconds.
6. **Stale cards** (plan call 11): count visits with no taps, and move a card back after 3.
7. **Every state from the board:** one tab only, loading (holds its space, `aria-busy`), saved, hidden, Intro Sent, and Nothing Yet ("No Picks Yet for Your Business", with Edit Your Page).
8. **How We Pick:** a short page or sheet with the pick rules in plain words.
9. **Events:** `grow_network_seen`, `grow_network_tab`, `grow_network_save`, `grow_network_hide`. No personal data in them.

## Code Facts (main at 08fd0d30)

- Owner order is in `components/account/refresh/owner/RefreshOwnerHome.tsx`: ForYouGreeting, OwnerCoverCard, ThenWhenYouHaveTime, `#picks` (FindsIsland), `#plan-day-slot` (PlanDayIsland), AccountRows, MemberFooter. Slot the section after ThenWhenYouHaveTime, in its own Suspense.
- `app/account/recommended/page.tsx` has the h1 "Recommended for You" and reads no tab today.
- Saves: `lib/saves/pendingSave.ts` (`announceSavedChange`). Logos: `lib/listings/logo.ts` (`entityLogo`, ticket 448).
- Visit counting: `account_visits` (H5, ticket 382) is already written on each /account visit.

## Build Rules

From the plan: 1, 7–11.

## Done When

- Phone (390) and desktop (1440) match board v2, with no overflow.
- Keyboard: tabs move with the arrow keys, every button has a spoken name, focus is visible.
- Every state above shows on Preview with staging data.
- With the flag off, /account and /account/recommended give the same HTML as main.
- The migration is on production before the merge.
