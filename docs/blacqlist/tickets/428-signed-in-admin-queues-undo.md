# Ticket 428: Signed-In Refresh, Admin Queues, Review Pages and Undo

**Phase:** V1.5 · **Priority:** P1 · **Status:** Built 2026-12-22, waits for the combined Preview walk with 430–432
**Depends on:** 426. DR-007 confirmed by the founder on 2026-12-20.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

C Ops Calm for the queues (F2), with Creative's fixes T04, T05, T07 and T11, and the founder's Undo (F4).

## Scope

1. **Claims:** a real table per Q4, with the place as the row header and "Review {Place} Claim". Phone cards keep every column, Proof included, with "Waiting {n} Days" as a tag.
2. **Receipts:** the receipt at 240×320 beside the list on desktop. On phone, tapping opens the receipt full width with the decision bar under it (T07). The receipt has alt text "Receipt from {Place}, {Amount}, {Date}". Buttons read "Approve Receipt" and "Reject Receipt". "Open Full Size: {Place} Receipt".
3. **Decision bar:** Approve and Reject only. It sticks on desktop with `scroll-padding-bottom`, and never on short screens (T04). Reject uses the Danger outline (N3).
4. **Shortcuts:** "A Approve · R Reject · J Next, when the list is focused". Keys work only while the list has focus. "Shortcuts: On · Turn Off" sits on every queue, as one saved setting (T05, U03).
5. **Undo (F4 as amended by DR-007, founder 2026-12-20):** the same toast on Claims, Receipts and Reviews. The row leaves Pending and the counts and rail badge drop at once. Undo puts both back. It is a real button named for what it undoes ("Undo Approval: Rock Steady Atlanta"). Focus moves to the next row. The toast is fixed to the viewport, above the decision bar on phone (v3 note e), in a `role="status"` region that is on the page from load. Timing: 10 seconds, paused while the toast is hovered or focused.
6. **Move Back to Pending** on both Approved and Rejected items (v3 note b), so the timer is never the only way back.
7. Keep `receipt-lifecycle-293` (`role="status"`, never "verified") and `admin-pending-counts`.

## Build Rules

From the plan's numbered rules: 8, 11–19, 24, 34, 36.

## Done When

- Unit tests cover Undo (restore and counts) and Move Back to Pending, and the shortcut setting can be turned off.
- Admin e2e specs pass locally against staging.
- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-428-…` covers phone and desktop.

## As Built (2026-12-22)

- **Queues:** Claims, Reviews and Receipts have their own new views (`ClaimsNew`, `ReviewsNew`, `ReceiptsNew` with `ReceiptQueue`, in `components/admin/refresh/`). The other queues use the shared kit. Entity and verification detail pages are on the kit too.
- **Decision bar:** Approve and Reject. It sticks on desktop, and never on short screens.
- **Shortcuts:** A, R, J and K work only while the list has focus. "Shortcuts: On · Turn Off" is one saved setting for every queue.
- **Undo:** the same toast on claims, receipts and reviews, 10 seconds, paused while hovered or focused.
- **Move Back to Pending:** on every approved, published or rejected item.

### How Undo Works

- Each reversal is guarded by the status the admin saw, so it never reverses a decision somebody else has made since.
- **Claims and reviews** (`lib/admin/moveBack.ts`): the owner, badge, photos, certification and queue row go back to what the audit log says they were.
- **Receipts** (`lib/spend/reverseReceiptReview.ts`): the purchase comes back out of `spend_events`, `flow_nodes` and `flow_edges`, so approving it again counts it once.
- **Emails** wait 30 seconds (`lib/admin/undoEmail.ts`), then go only if the same decision still stands. This applies only with the flag on.

### Known Limit

A review that is published, emailed, moved back later and published again emails the owner a second time.

### Privacy Guards Widened

`aggregate-privacy.test.ts` allowed one file to write to the spend graph. It now allows two, the review and its undo, and a new test checks that the undo skips opted-out spend before it touches a total. `unlisted-wait.test.ts` lists the undo file as not public.

### Tests

`tests/signed-in-admin-428.test.ts` and `signed-in-admin-428-facts.test.ts`, 28 tests, on `tests/helpers/fakeDb.ts`. An Undo walk against staging passed 20 checks, and staging was put back afterwards.
