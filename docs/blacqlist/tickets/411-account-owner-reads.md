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

1. **O1 `pageToDos`** (changed 12-19, see Linked To-Dos below; built in 408):
   - The full plan-aware Page Strength list for the chosen page: `loadFinishData` → `checklistForPage` → `pageToDos` (`lib/listings/pageToDos.ts`). This replaces the 8-step `pageSteps`.
   - Returns `{ open, done, doneCount, total, editHref }`. Every item carries its `href` to the edit card and its tab name.
   - Pre-credit stays: what signing up already filled (Where to Find Us, often the tagline) counts as done, so no owner starts at 0.
   - With nothing open, the next goal is the first post.
2. **O2 `weekVsLast(listingId, tier, now)`:**
   - **New Reviews:** this 7 days vs the 7 before. All plans.
   - **Posts:** this month vs last. All plans.
   - **Page Views** (via `pagePeriodCounts`): Starter and up see this week only. Growth and up add vs last week (`canCompare`, `periodChange`).
   - **Free stays as today:** no views.
   - Copy says "{n} More", "Same as Last Week" or "{n} Fewer", never red and never "down".
3. **One Thing Today on /account:**
   - Reuse `oneThingToday` (`lib/dashboard/oneThing.ts`), with inputs from `needsYouItems` and the top open item of `pageToDos`. Its button uses that item's `href`.
   - A review to answer comes before a page step when the plan allows replies.
   - It runs under `accountRefresh`, not `habits`.
4. **Cover photo read:** `cover_image_path` → `resolveCoverImage` for the chosen page (`pickPageId`).

## Linked To-Dos (founder, 2026-12-19)

Founder: "the your page and to-dos should link to the relevant edit or area page. I don't want to have to guess what else is left to do as a page owner."

- **Every to-do row is a link** to the card it is filled in (`/dashboard/pages/{id}/edit#{anchor}`, which opens that tab), or to its area page (Messages, Receipts, reviews). Never plain text.
- **What's left is the whole list:** the editor's plan-aware Page Strength list (`computePageChecklist` via `checklistForPage` in `lib/listings/pageToDos.ts`), not the 5 Business Home steps. Items the plan can't reach are left out.
- **Shared piece:** `PageToDoList` (`components/account/refresh/PageToDoList.tsx`, built in 408 on PR #656). Open items first, biggest win first, each with its edit tab ("In Photos & Video"); done items below, also links, marked Done in words.
- Business Home uses it under "What's Left on Your Page" with `accountRefresh` on; flag off keeps the old Finish Your Page card.

## Creative Notes (v2 review, 12-19)

Source: Creative review notes, `creative-studio/projects/blacqlist-my-account/reviews/2026-12-19-r3-v2-notes-for-software.md` (12-19). Folded in as build requirements; DR-012/013/014 stay PROPOSED until Creative confirms.

- **D1:** one weekly stat set per plan, worded one way everywhere. Only week-on-week numbers go under "This Week vs Last". Monthly counts (Posts This Month) and Next Payout sit outside that strip.
- **Founder decision, 2026-12-19:** Free owners do not see page views. Free shows reviews and posts only.
- **D2 (proposed DR-013):** the Weekly Snapshot counts toward the 2-a-week alert cap, shared with member alerts for anyone who is both.
