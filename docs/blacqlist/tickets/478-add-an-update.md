# 478: Add an Update under a published review

**Founder, 23 Dec 2026:** the guide used to say "Update your review.", but members can't edit a published review. Picked: build Add an Update. One update per review, moderated like a review, the owner is emailed when it posts and can reply. The original text and stars never change.

## What to build

- **Migration:** a `review_updates` table:
  - `review_id`, unique, so there is one update per review;
  - `body`;
  - `status`, with the same values reviews use;
  - `created_at`, `published_at`, `reviewed_by`.
  - RLS: the author inserts; the public reads published rows.
  - Staging first. Prod only on the founder's OK.
- **Member:**
  - the action is `lib/actions/reviews/addReviewUpdate.ts`. It checks sign-in, that the member wrote the review, that the review is published, that it has no update yet, and the length;
  - an "Add an Update" button on My Account reviews (`ReviewsView`) and beside the member's own review on the business page.
- **Admin:**
  - updates appear in the review queue and on the review detail page (`ReviewsNew.tsx`, `ReviewDetailNew.tsx`);
  - approve and reject work as for reviews;
  - `removeReviewContent` covers updates too.
- **Owner:**
  - an email through `lib/email/reviewNotices.ts` when the update posts;
  - replies reuse `submitReviewResponse`.
- **Display:**
  - in `ReviewList` and `ReviewCard`, a dated "Update" goes under the original;
  - the original text, stars and date stay as they were.

## Checks

- Vitest: one update per review; only the author can add one; only to a published review; moderation states.
- Staging walk:
  1. A member adds an update.
  2. An admin approves it.
  3. The public sees it.
  4. The owner email is queued.
- Then 481.
