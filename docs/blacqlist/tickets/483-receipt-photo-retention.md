# 483: Receipt photos are deleted 12 months after review

**Founder, 23 Dec 2026:** keep receipt photos for "12 months".

## What it does

- The daily clean-up (`app/api/cron/expiry/route.ts`) deletes a receipt photo 12 months after the receipt was approved or declined.
- The receipt stays: amount, date, business and decision don't change, so totals don't move.
- A receipt still waiting for review keeps its photo.
- If a delete fails, the run shows red and the next day's run tries again.

Rules: `lib/services/expiry/receiptPhotos.ts`. No switch and no database change. Production had 0 receipts on 23 Dec 2026, so the first photo can't be due before late December 2027.

## Not in this ticket

The Privacy Policy doesn't state the 12 months yet. It can once this is live, in a later policy update with the founder's OK on the words.

## Checks

`tests/receipt-photo-retention-483.test.ts`.
