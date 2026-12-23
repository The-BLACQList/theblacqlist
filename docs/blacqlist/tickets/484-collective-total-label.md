# 484: The Collective's Total Says What It Counts

**Founder, 23 Dec 2026:** yes to "Total spent with businesses on The BLACQList" (relayed by Ops; merge asked separately).

## The gap

"How We Count Community Spend" called the total "Total spent with Black-owned businesses". The total adds every approved receipt from a business on The BLACQList, and that includes Ally businesses.

## What changed

- `app/(public)/flow-map/methodology/page.tsx`, section 4: the label is now "Total spent with businesses on The BLACQList".
- Same page, section 3: "Spent with businesses on The BLACQList, not circulated: one hop, not velocity." (founder, 23 Dec 2026, option A, relayed by Ops)
- `tests/flow-map-methodology.test.ts` keeps both old labels from coming back.

## Not changed

- Section 8's caution against scaling the figure up to "total spending with Black-owned businesses": the founder chose to keep it (23 Dec 2026). It doesn't label our figure.
- `components/flow-map/FlowSummaryCards.tsx`, "Unique Black-owned businesses". No page uses it.
