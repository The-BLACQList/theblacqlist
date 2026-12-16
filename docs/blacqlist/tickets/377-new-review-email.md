# Ticket 377: New Review Email

**Status:** Merged #589 `7760b098` (founder OK 2026-12-16). Code only, no migration.

## Why

This is D3 from the friction review of 2026-12-15 (`docs/blacqlist/product/friction-review.md`).

**Founder D3 yes 2026-12-16, live now, always on.** Every page owner gets it, like the claim and approval emails. There is no switch.

Owners had no way to know a review had landed unless they opened their page. A review with no reply looks like nobody is home.

## What Changes

**1. When It Goes**
- When an admin publishes a review (`moderateReviewAction`), the moment it shows on the page.
- Once per review. Publishing a review that is already live sends nothing.
- Not when the review is written. New reviews are held (`status: 'intake'`) until an admin checks them, so the owner would be told about something they can't see.
- Never for a rejected, held or removed review.

**2. Who Gets It**
- The page's owner (`owner_user_id`), at the address on their account.
- Skipped when:
  - the page is unclaimed
  - the page is deleted
  - the owner wrote the review
  - the owner is banned or restricted (`standingFor`, ticket 303). If standing can't be read, the email is skipped.

**3. What It Says** (`lib/email/templates/new-review.tsx`)
- Subject: "New Review for <Page Name>". Heading: "<Page Name> Has a New Review".
- The stars and "Jasmine R. rated it 4 out of 5."
- The review title and an excerpt, cut at a word, never past 200 characters.
- The reviewer's first name and last initial, the same as the page shows. Never their email: a display name that looks like an email becomes "A Customer".
- A Read the Review button to the review section of the public page (`#reviews-heading`), where owners reply.
- Starter and up (`canAccess(tier, 'review_response')`): a Reply to Reviews line.
- Free: "Replying comes with Starter." with a See Starter link to `/dashboard/upgrade?page=<id>`.

**4. Never Slows the Publish**
- The send runs in `after()`, once the admin's response has gone.
- It never throws. A failure logs `[review-email] new-review email failed for review <id>`, with nothing about the reviewer.
- With no `RESEND_API_KEY` it only logs, as every email does.

## Not Changed

- **No preference switch.** The founder picked always on.
- **No email when a review is written.** It isn't visible yet (see 1).
- **No email for owner replies or removed reviews.**

## Files

- `lib/email/newReviewCopy.ts` (new): subject, excerpt cap, reviewer name, stars, who and when.
- `lib/email/reviewNotices.ts` (new): `sendNewReviewEmail`.
- `lib/email/templates/new-review.tsx` (new).
- `lib/actions/admin/moderateReview.ts`: schedules the send on first publish.
- `tests/new-review-email-377.test.ts` (new).

## Check

- Typecheck, lint and the full unit suite pass (383 files, 7,410 tests).
- No real email was sent.
