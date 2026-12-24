# 487: Stop telling owners that a claim, or a Free page, includes review replies

**Founder, 23 Dec 2026:** "yes, approve all three wording changes" (given in the Marketing session; decision `dec_review-reply-wording-corrected-on-three_9ce826`).

**Founder, 23 Dec 2026, later:** "yes, approve all four changes, including the 7-day review count" (same session; decision `dec_four-more-review-reply-lines-corrected-p_7a20cb`).

Replying to reviews needs Starter or higher (`review_response` in `lib/stripe/features.ts`, enforced in `submitReviewResponse`). Three pieces said claiming was enough, and Free owners were told their reviews were waiting for an answer.

## Guides and article (first approval, plus the first-week guide's last line)

| Piece | Now says |
| --- | --- |
| Guide "Start Here: Your First Week as an Owner" | "What that gets you, immediately: you update your own information and you add your own photos." The paragraph starting "That last one matters more" is removed. |
| Same guide, last line | "Then get back to running your business. Come back when a review lands, and read it." |
| Guide "How to Write a Review That Helps Someone Decide" | "If you reply to a review, use your own voice. Acknowledge the concern." The rest of the paragraph stays. |
| Article "A Page, Not a Listing" | "You say what you are known for." The sentence about responding to reviews is removed. |

- `scripts/seed-editorial-launch.ts` holds the repo copy. The site shows the database copy.
- The database change replaces only these four passages. It stops, changing nothing, unless each one is found exactly once. Never re-run the whole seed.

## Account pages (second approval)

| Place | Who sees it | Now says |
| --- | --- | --- |
| My Account, Claims, none yet | Anyone with no claims | "If you run a place listed on The BLACQList, claim its page to add photos and keep its details right." |
| My Account, Why This Tip? | Free owners | "We pick one thing a day: the biggest step left on your page first, then a post or a photo idea." |
| My Account greeting | Free owners | "2 New Reviews" or "1 New Review" |
| To-do "Read New Reviews" (My Account, Business Home, weekly owner email) | Free owners | "2 reviews this week. Replying comes with Starter." or "1 review this week. ..." |

- On Free, both review lines count reviews published in the last 7 days (`countReviewsForOwner`). With none, both disappear.
- Starter and up are unchanged: every published review with no reply yet.

## Status

- Staging: all four passages changed 23 Dec 2026, undo tested.
- Production: the three guide passages changed 23 Dec 2026 on the founder's OK, and read back. The article "A Page, Not a Listing" read differently live, so its sentence changed separately the same day on the founder's OK, and was read back.
- Code: merged #736 `e638a034`, 23 Dec 2026.
