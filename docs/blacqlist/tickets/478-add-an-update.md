# 478: Add an Update under a published review

**Founder, 23 Dec 2026:** the guide used to say "Update your review.", but members can't edit a published review. Picked: build Add an Update. The original text and stars never change.

## Founder picks (23 Dec 2026, workshop board)

1. **A:** the update sits under the original review, with its own date.
2. **A:** the owner can reply once to the review and once to the update.
3. **A:** when an update isn't published, the member sees why, and can fix it and send it again.

Defaults: words only, up to 1,000 characters. Any time after the first review is live. If the first review comes down, its update does too. Replying stays a Starter feature.

## What was built

- **Database:** `20270122000000_review_updates.sql`. One row per review (`review_id` is unique, and goes with the review).
  - The public can read published updates of published reviews, and only the columns the page shows.
  - Nobody writes from their own sign-in. The server checks who they are, then writes.
- **No switch.** Where the table isn't there yet, the reads fail quietly and nothing new shows. The code can go out before the database change.
- **Member:**
  - "Add an Update" on My Reviews, and a "You Reviewed This Place" card on the page itself.
  - Both open `/account/reviews/[id]/update`.
  - My Reviews shows the update as Being Checked, Not Published (with the reason and Fix and Send Again) or live.
- **Public page:** both layouts show "Update from Jasmine" with its date under the review, then the owner's reply.
- **Owner:**
  - Replies through `submitReviewResponse` with `update_id`. One reply, kept once it is up.
  - Gets the "New Update on a Review of …" email once the admin's Undo has passed.
  - "Reviews to answer" still counts first reviews only.
- **Admin:**
  - Updates sit in the review queue with an Update tag, and count in the menu number.
  - An update waits there only while its first review is live.
  - Publish, Don't Publish (a reason is required), Undo, Move Back, Remove This Update and Remove This Reply.
- **Reports:** a member can report an update or the reply to it.

## Checks

- `tests/add-an-update-478.test.ts`, `tests/review-update-email-478.test.ts`, `tests/migrations/review-updates.test.ts`.
- Database change run on staging 23 Dec 2026. Staging walk passed on local dev at 320, 390 and 1280: write, don't publish, undo, fix and send again, publish, owner reply, report, first review taken down. Test rows removed.
- Next: a Preview for the founder.
- Prod database change and merge: each on the founder's OK. Undo is at the top of the migration file.
- Then 481.
