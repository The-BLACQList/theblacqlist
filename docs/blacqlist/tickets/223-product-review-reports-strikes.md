# Ticket 223: Product review queue, spot checks, listing reports and strikes

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged into `staging/shop` #518 (9932c135), 2026-12-11; migration `20261224000000` applied to staging only
**Depends on:** 221, 222
**Gates:** planned with no new migration (221 adds the queue types), but 355 needed one: `20261224000000_product_review.sql` (hidden products, Proof Photos, the strike functions), staging only, GATE-DATA for prod. See Build Notes. Admin-only, plus the public report button behind `FEATURE_CART`.
**Decision record:** founder, 2026-11-13, pick 4. The founder approves each seller's first products, then spot checks, shopper reports and strikes.
**Ticket 300 (2026-12-01):** gallery photos already have Report This Photo (`queue_type = 'photo_report'`, `lib/actions/media/reportPhoto.ts`) and an admin **Remove Photo** on `/admin/reports`. When 221 redefines the `moderation_queue` type CHECK, it must keep `photo_report` (and `review_report` from ticket 303).
**Ticket 355 (founder, 2026-12-10):** held photos and private Proof Photos join this queue. Where this ticket and 355 differ, **355 wins**.

## Why

The provenance check only catches tagged images. People catch the rest: the founder at first, then shoppers.

## Scope

In:
- **The admin queue** at `/admin/marketplace/review`, reusing `app/admin/reports` patterns and `lib/actions/admin/resolveQueueItem.ts`.
  - Each item shows the product, every photo at full size with its provenance verdict and attestation time, variants and prices, the restricted attestation, and the seller's trust level, strikes and history.
  - Actions:
    - **Approve**, which sets `review_status = approved`, increments `seller_status.approved_count`, and makes the seller `trusted` at 3;
    - **Reject** with a reason, chosen from a list plus a note, and emailed to the seller;
    - **Reject + strike**.
  - Spot checks use the same screen, with a "Spot check" tag. The product stays live while it waits.
  - **Held photos (355):** a photo the seller kept in a real slot after an AI-edited flag. Actions: **Approve** (shown as real), **Move to Styled**, **Remove**. No strike for a held photo that was never public.
  - **Request Proof (355):** on a report or a spot check, the admin can ask for a private Proof Photo: the item next to a handwritten note with the shop name and that day's date.
    - The seller uploads it from the dashboard within 7 days. If not, the item is hidden (no strike) until a Proof Photo is approved.
    - Stored in `product_proof_requests` and a private bucket, readable by admins only, never public. Deleted 90 days after the case closes.
    - Asking for proof is not a strike. One appeal by reply within 14 days, as in 303.
- **Shopper reports.** "Report this listing" on the product page (217) and in the cart. It offers 5 reasons, one of them "Doesn't Match the Item" (355), and an optional note, and works signed in or signed out, with a rate limit like the existing report endpoints.
  - It writes `moderation_queue` with `queue_type = 'listing_report'`.
  - Three open reports on one product hide it until reviewed.
- **Strikes:**
  - An upheld report or a reject with strike adds 1.
  - At 3 strikes, `suspended_at` is set and every product of that seller leaves the purchasable view.
  - Open orders still have to be fulfilled, and the seller is emailed.
  - The founder can clear strikes and unsuspend, with a note.
  - Every action writes to the existing admin audit log.
- **Emails** to the seller, through `lib/email/resend.ts` with new templates and previews on `/admin/email-preview`:
  - approved;
  - rejected (reason);
  - strike (count, reason);
  - suspended;
  - proof requested (355), with a reminder on day 5 and the hidden notice on day 8.
- **The admin marketplace page** shows queue counts.

Out:
- Automated image classifiers. They'd be a spend decision, revisited after launch.

## Checks

- A new seller's 1st, 2nd and 3rd products queue. The 4th is live at once, and about 10% of later saves queue. Test the sampling with a seeded random number.
- A rejected product never appears in the view.
- 3 strikes removes every product of that seller from the view, and unsuspending restores them.
- The report endpoint is rate-limited and needs no account.
- **355:** a Proof Photo is unreadable to anyone but an admin (RLS + bucket policy test); a request with no upload hides the item after 7 days; Approve on a held photo shows it in the gallery.

## Build Notes (2026-12-11)

- **Why a migration after all.** 221 added the queue types, but 355 asks for things the 221 tables can't hold:
  - `marketplace_products.hidden_at` and `hidden_reason` (`reports` or `proof_overdue`), so a product can leave the Shop without losing its approval. The purchasable view now checks `hidden_at`.
  - `product_proof_requests`, with RLS on and no policies (service role only), plus the private `product-proofs` bucket (JPEG, PNG, WebP, 10 MB).
  - `seller_record_approval`, `seller_add_strike` and `seller_clear_strikes`: counting and pausing in one statement each, so two admins can't double count. Service role only; anon and signed-in users can't call them.
  - The review guard now refuses a direct write to `hidden_at` or `review_status` from a seller.
- **Where:** `/admin/marketplace/review` has two tabs, To Review (new sellers, spot checks, held photos, Proof Photos sent back, reports) and Waiting on Seller, with a Sellers with Strikes list below. Counts show on `/admin/marketplace`. Sellers see Proof Photo requests and a "Your Shop Is Paused" notice on `/dashboard/products`.
- **Reports:** 10 per hour per person or IP, one open report per person per product, and 3 open reports hide the product until an admin dismisses them or approves a Proof Photo. Shop sweep M7: only reports from accounts at least 7 days old count towards the 3; others still go in the queue.
- **Proof Photos:** the daily `cron/expiry` run sends the day 5 reminder, hides the product after day 7 with the day 8 notice (no strike), and deletes the photo 90 days after the case closes. It runs only when `FEATURE_CART` is on.
- **Result message:** a decision refreshes the queue, so the answered card leaves the page. The result shows in a line at the top of the page instead.
- **Not in this PR:** Report This Listing in the cart waits for the cart page (225). The product page has it now.
- **Emails:** 7 seller emails (approved, not approved, strike, paused, Proof Photo request, reminder, hidden). All preview on `/admin/email-preview` under Shop Seller Emails. The founder can clear strikes and unpause with a note, and every action writes the audit log.
- **Checks:** unit tests in `tests/product-review-223.test.ts`, migration tests in `tests/migrations/product-review.test.ts`, and `e2e/product-review.spec.ts` (report, approve, request proof, seller upload, approve proof, email preview), 5/5 locally against staging; CI doesn't run it.
- **Running the e2e locally:** Turbopack refuses a symlinked `node_modules`, so a worktree needs a real copy (`cp -c -R`). A dev server started by hand also needs Playwright's Turnstile test site key and `FEATURE_JOBS_OPEN`, as in `playwright.config.ts`.
