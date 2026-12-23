# 484: The Collective's Total Says What It Counts

**Founder, 23 Dec 2026:** yes to "Total spent with businesses on The BLACQList" (relayed by Ops; merge asked separately).

## The gap

"How We Count Community Spend" called the total "Total spent with Black-owned businesses". The total adds every approved receipt from a business on The BLACQList, and that includes Ally businesses.

## What changed

- `app/(public)/flow-map/methodology/page.tsx`, section 4: the label is now "Total spent with businesses on The BLACQList".
- `tests/flow-map-methodology.test.ts` keeps the old label from coming back.

## Not changed, still the founder's call

- Section 3 of the same page still says "Spent with Black-owned businesses, not circulated".
- Section 8's caution against scaling the figure up to "total spending with Black-owned businesses". It doesn't label our figure.
- `components/flow-map/FlowSummaryCards.tsx`, "Unique Black-owned businesses". No page uses it.
