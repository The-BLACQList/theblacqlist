# 479: A review keeps the date it was written

**Founder, 23 Dec 2026:** ticketed from the guide workshop. Found: approving a review sets `published_at` to now (`lib/actions/admin/moderateReview.ts:47`), and `components/entity-page/ReviewList.tsx:71-73` shows `published_at`. So a review approved late can show a date after the owner's reply to it.

## What changed

- **The page shows the date a review was written** (`created_at`), in both layouts: `EntityReviewsSection` and the chapters layout (`chapters/model.ts`). Reviews list newest written first.
- **`published_at` still means "when it went live".** Owner Insights counts reviews by it. Approving again keeps the first date; Undo still clears it.
- **Seed:** the example-business seed now sets `created_at` from the fixture, so sample reviews are written before they go live and before the owner replies.
- `components/entity-page/ReviewList.tsx` is not used anywhere, so it is left as is.

## Data

- **Prod, read-only, 23 Dec:** 0 published reviews, so there is nothing to repair.
- **Staging, 23 Dec:** 12 sample reviews had `created_at` after they went live, or after the owner's reply. The seed had left `created_at` at the insert time. Each was set to `least(published_at, owner_responded_at − 2 days)`. Rollback JSON: `software-agent-bundle/projects/theblacqlist/qa/review-dates-479/staging-rollback-2026-12-23.json`.

## Checks

- `tests/review-dates-479-480.test.ts`: approve, re-approve and reject; the query and both layouts; the seeded dates are in order.
- Preview: review cards show the written date.
