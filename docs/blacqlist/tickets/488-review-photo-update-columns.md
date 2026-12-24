# 488: Members can only change their own part of reviews and photos

**Found 23 Dec 2026** while reading the review code for ticket 478.

## The gap

A database row rule says which rows a member may update, not which columns. Two rules were wider than the app:

- **Reviews.** The May 2026 rule for owner replies let a signed-in page owner change any field of a published review on their own page through the API: stars, words, dates, author.
- **Photos.** An uploader could approve their own review photo, or move a photo they uploaded to another page.

No screen offers either. Both were confirmed on staging from the database's own rules and grants, without trying them on real rows. The test shows them on a throwaway database.

## What changed

- **`20270121000000_reviews_media_update_columns.sql`** leaves members two columns on reviews (`owner_response`, `owner_responded_at`) and one on photos (`alt_text`).
- **Not changed:** the row rules, the service role, and all app code. Albums, approvals, moderation, Move Back and removals already run through the service role on `main` and `staging/shop`.

## Release

**Done 23 Dec 2026, with the founder's OK.** Database change only, no deploy.

- **Staging:** run, then checked as a page owner and as an uploader inside a transaction that was rolled back. The reply and the description saved. Changing stars or words, approving a photo and moving a photo were all refused.
- **Production:** it had the same whole-row grants as staging before. After: `authenticated` has only the three columns above, `anon` has none, the service role is unchanged. Checked from the grants, with no test writes.
- **Not checked:** whether anyone used the gap before it was closed.

## Checks

- `tests/migrations/reviews-media-update-columns.test.ts` (needs a throwaway Postgres; skipped elsewhere).

## For ticket 478

`review_updates` needs the same care: no member insert or update rule wider than the columns the app writes.
