# Ticket 411: Owner Reads for My Account (O1, O2, One Thing Today)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 408.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_ACCOUNT_REFRESH`.
**Decision record:** founder, 2026-12-19, My Account round 3: C for members, Blend 1 for owners and sellers, habits G0, G1, O1, O2 ([plan](../product/account-refresh-plan.md)). Board: https://claude.ai/artifact/Q1TEJEJaPuz1Rhbdr3W7Df
**Creative:** Blend 1 recheck pending; its build blockers are added here before work starts.

## Scope

These are pure functions plus soft-failing reads, with unit tests. Nothing shows on the page yet.

1. **O1 `pageSteps`:**
   - The 3 sign-up steps (name, category, location), always done, plus `pageChecklist` (`lib/dashboard/home.ts`: cover, tagline, description, contact, button) = 8 steps.
   - Returns `{ done, total: 8, next }`, with Add a Cover Photo first when the cover is missing.
   - At 8 of 8, `next` is the first post.
2. **O2 `weekVsLast(listingId, tier, now)`:**
   - **New Reviews:** this 7 days vs the 7 before. All plans.
   - **Posts:** this month vs last. All plans.
   - **Page Views** (via `pagePeriodCounts`): Starter and up see this week only. Growth and up add vs last week (`canCompare`, `periodChange`).
   - **Free stays as today:** no views.
   - Copy says "{n} More", "Same as Last Week" or "{n} Fewer", never red and never "down".
3. **One Thing Today on /account:**
   - Reuse `oneThingToday` (`lib/dashboard/oneThing.ts`), with inputs from `needsYouItems` and `pageChecklist`.
   - A review to answer comes before a page step when the plan allows replies.
   - It runs under `accountRefresh`, not `habits`.
4. **Cover photo read:** `cover_image_path` → `resolveCoverImage` for the chosen page (`pickPageId`).

## Creative Notes (v2 review, 12-19)

Source: Creative review notes, `creative-studio/projects/blacqlist-my-account/reviews/2026-12-19-r3-v2-notes-for-software.md` (12-19). Folded in as build requirements; DR-012/013/014 stay PROPOSED until Creative confirms.

- **D1:** one weekly stat set per plan, worded one way everywhere. Only week-on-week numbers go under "This Week vs Last". Monthly counts (Posts This Month) and Next Payout sit outside that strip.
- **Founder question still open:** which stats Free owners get. Until answered, Free shows reviews and posts only (plan default).
- **D2 (proposed DR-013):** the Weekly Snapshot counts toward the 2-a-week alert cap, shared with member alerts for anyone who is both.
