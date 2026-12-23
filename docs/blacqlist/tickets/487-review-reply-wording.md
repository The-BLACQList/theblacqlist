# 487: Guides stop saying that claiming a page unlocks review replies

**Founder, 23 Dec 2026:** "yes, approve all three wording changes" (given in the Marketing session; decision `dec_review-reply-wording-corrected-on-three_9ce826`).

Replying to reviews needs Starter or higher (`review_response` in `lib/stripe/features.ts`, enforced in `submitReviewResponse`). Three pieces said claiming was enough.

## What changed

| Piece | Now says |
| --- | --- |
| Guide "Start Here: Your First Week as an Owner" | "What that gets you, immediately: you update your own information and you add your own photos." The paragraph starting "That last one matters more" is removed. |
| Guide "How to Write a Review That Helps Someone Decide" | "If you reply to a review, use your own voice. Acknowledge the concern." The rest of the paragraph stays. |
| Article "A Page, Not a Listing" | "You say what you are known for." The sentence about responding to reviews is removed. |

- `scripts/seed-editorial-launch.ts` holds the repo copy. The site shows the database copy.
- The database change replaces only these passages. It stops, changing nothing, unless each one is found exactly once. Never re-run the whole seed.

## Status

- Staging: changed 23 Dec 2026, undo tested.
- Production: not changed. Needs the founder's OK to read and then write these three passages.
