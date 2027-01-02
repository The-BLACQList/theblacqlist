# 511: Architects & Engineers, and Business Supplies & Wholesale

**Founder, January 1, 2027:** "add the new categories and start on the next batch"

## Why
The national seeding found certified Black-owned firms with no category that fits. Architects and engineers would land in Business Consulting or Home Services. Companies that sell supplies to other businesses would land in Gift Shops or Consulting. Both are wrong, so these firms were held back.

## Change
Two new categories under **Professional Services**:

| Category | For | Level |
|---|---|---|
| Architects & Engineers | Architects, engineers, surveyors, drafting | The group's own |
| Business Supplies & Wholesale | Office, medical, building and packaging supplies sold to businesses | Supplier by default; maker or local also allowed |

- **Search** knows everyday words for both, such as "architect", "surveyor", "wholesale" and "distributor".
- **Near misses fixed:** "for the whole family" no longer matches "wholesale", and "sound engineer" and "software engineer" lead to music and software, not architects.
- **The category guide** in Add Your Page suggests them.
- **Professionals chip:** architects and engineers show under it. Wholesalers sell goods, so they don't.
- **Page look:** a wholesaler's Page uses the shop layout, and an architect's uses the professional one.

## What Stays
- No Page moves when this merges, and no owner's Page looks different. Only Pages later placed in these categories use them.
- "Engineer" alone is not a guide word, because sound and software engineers do other work.

## Release
Founder, January 2, 2027: "yes, add the categories and merge 766"

1. **Done January 2, 2027, and checked.** Run migration `20270125000000_two_business_categories.sql` on production (GATE-DATA). Categories went from 226 to 228; no Page moved.
2. **Done January 2, 2027.** PR #766 merged as `477784ed`, production deployment `dpl_4ubtmtT7E4QSJRHNAUgBuht95NbJ`.
3. **Done January 2, 2027.** Ten live pages checked at phone size, both new category filters included: no page errors. Health check clean, no new Sentry issues, sitemap still 809 addresses. Both categories are empty until a seeding batch is approved.

## Undo
Revert the PR, or go back to `dpl_9qV7P9txBkrhqSGZD4QGcvQ8k2hs`. The two rows can stay. To remove them, move any Pages off them first, then run the DOWN plan in the migration header.

## Tests
`tests/business-categories-511.test.ts`, `tests/migrations/two-business-categories.test.ts` (needs a local Postgres), `tests/fixtures/grid-relevance-evals.ts`.
