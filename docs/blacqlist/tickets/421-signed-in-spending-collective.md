# Ticket 421: Signed-In Refresh, My Spending and The Collective

**Phase:** V1.5 · **Priority:** P1 · **Status:** Built, waits founder OK (2026-12-21)
**Depends on:** 418.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

Both pages use the Data template.

## Scope

1. Tiles move to `StatTile`. Bars are ink on the #DDDCE2 track with a 1px outline and the value in text.
2. Charts follow rule 22.
3. The Collective threshold rules (≥5 receipts) are unchanged.

## Build Rules

From the plan's numbered rules: 9, 22, 23, 38, 40.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-421-…` covers phone and desktop.

## As Built (2026-12-21)

All of it is behind `FEATURE_SIGNED_IN_REFRESH`. With the flag off, each page keeps today's markup. The pages still do every read and every threshold check; the new views only lay the figures out.

**Pages**

| Page | New look | Flag off keeps |
| --- | --- | --- |
| `/account/spending` | `SpendingView`: StatTiles (Counted Spend, Businesses Supported, Average Month), By Month as a table with ink bars, By Category with share bars, See The Collective, the private note | Today's hero, bars and lists |
| `/account/community-spend` | `CollectiveView`: StatTiles (Total Spent by The Collective, Counted Receipts), Top Businesses, Top Cities and Top Categories as ranked lists, the privacy Notice | Today's dark hero and panels |

**New parts**

- `components/signed-in/member/ShareBar.tsx`: Ink on the #DDDCE2 track with a 1px #85838A outline (3:1 on white). Hidden from screen readers; the value is always written beside it.
- `components/signed-in/member/SpendingView.tsx`: also exports `TileRow` (two tiles across on a phone, three on desktop; an odd last tile spans the phone row).
- `components/signed-in/member/CollectiveView.tsx`.

**States**

- **My Spending:**
  - Empty: one card, no zero tiles (rule 40). "No Spending Tracked Yet" with Add Your First Receipt, or "Nothing Approved Yet" with View My Receipts when some are waiting.
  - Thin (1 approved receipt): the Thin note "One receipt counted so far." with Add Another Receipt.
  - Filled: tiles, the waiting Notice, By Month, By Category. Average Month drops out when no month in the window has spend.
- **The Collective:**
  - Empty (below 5 counted receipts): "Totals Show at 5 Receipts", no figures.
  - Thin (totals, no breakdowns): "No Breakdowns Yet" with View Your Receipts.
  - Filled: tiles and the ranked lists. Each list's bars scale to its top row.

**How it meets the rules**

- **Charts (22, 23):** By Month is a real table (sr-only caption and column heads, month as a row header), every value is text, bars are drawing only.
- **Type and targets (9, 38):** nothing under 12px; every link and button 44px or more.
- **Empty (40):** no zero tiles; one action per empty card.
- **Thresholds:** unchanged. `AGGREGATE_MIN_TRANSACTIONS`, the `.gte` reads and the opt-out filter stay in the page; the view never sums, counts or filters.
- **Wording:** "Counted Spend", "Nothing Approved Yet", "No Spending Tracked Yet", "All totals are aggregated." and "approved." all kept; no "verified".

**Tests**

- `tests/signed-in-spending-collective-421.test.ts` (14): both pages branch on the flag and keep today's markup; the new files have nothing under 12px, no gold, no bold, no "verified"; the Collective view does no sums or threshold reads; Empty, Waiting, Thin and Filled render for both views.
- The legal-wording-318, aggregate-privacy, spend-vocabulary and receipt-lifecycle-293 tests pass unchanged.
- Full vitest: 431 files passed, 47 skipped. `tsc --noEmit --incremental false`: 0 errors.

**Walk** (`qa/walk-421-2026-12-21`, local `next dev` on staging data, member `supporter@test.blacqlist.dev`)

- Flag on, 320 / 390 / 1440: My Spending Empty, Waiting, Thin, Filled; The Collective Empty, Thin (totals + Top Categories), Filled. All pass: data-look new, the right state, one h1, no sideways scroll, nothing under 12px, targets 44px or more. See The Collective opens The Collective.
- Flag off: both pages give the same HTML as `origin/main`.
- Every seeded row (receipts, spend rows, flow nodes) was removed by id; staging counts match before.

**Note for later (not changed here):** on staging every published listing has a category, so once The Collective's totals show, Top Categories always has rows. The "No Breakdowns Yet" state is reached only by the render test. Top Categories has no per-category threshold (today's behaviour, held with the totals since 286); this ticket keeps it as is.
