# 479: A review keeps the date it was written

**Founder, 23 Dec 2026:** ticketed from the guide workshop. Found: approving a review sets `published_at` to now (`lib/actions/admin/moderateReview.ts:47`), and `components/entity-page/ReviewList.tsx:71-73` shows `published_at`. So a review approved late can show a date after the owner's reply to it.

## What to build

- **Approving a review:**
  - keep the first `published_at` if one is set; otherwise use `created_at`;
  - re-approving never moves the date.
- **The review list** shows the written date (`created_at`).
- **Prod:**
  - a read-only count of reviews where `published_at` is more than a day after `created_at`, reported to the founder;
  - a data repair only on the founder's OK.
- **Staging:** fix the sample dates.

## Checks

- Vitest for `moderateReview`: approve, re-approve, and approve after reject all keep the date.
- Preview: review cards show the written date.
