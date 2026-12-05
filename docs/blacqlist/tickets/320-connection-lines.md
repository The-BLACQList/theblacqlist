# Ticket 320: Connection Lines for Spenders and Owners

**Status:** Merged #468 (`df6c882`) 2026-12-05, founder "merge 319 and 320". Rebased onto main after #467 (same tree CI passed), CI 7/7 again before merge. Prod deploy Ready Sat 5 Dec 11:32 ET; `/api/health` and `/api/health/flows` 200, no error logs.

## Why

On 2026-12-05 the founder asked that "spenders see their connection thread animation when they purchase, and also business owners see their thread connection animation(s) when they receive and approve receipts".

- **Spenders:** ticket 298's draw-in played only from a small "See Your Line" text link under the share post. My Receipts, the "Receipt Added" and "Receipt Updated" banners, and a fix-and-resend never offered it.
- **Owners:** nothing. The Collective never knew which businesses the reader owns, and the review page never linked to the map.

**Founder picks (2026-12-05):**

- **Spender:** the share page stays first. "See Your Line" becomes the main gold button, labelled **Make the Connection** ("1, but "Make the Connection" is nicer"). The same button goes on My Receipts rows, both banners and the counted page.
- **Owner:** "Yes, dashed till approved." While another shopper's receipt waits for the owner, the owner sees a dashed gold line into their business. Approve turns it solid.
- **Timing:** before D0 if OK'd by Sun 6.

The owner's button reads **See the Connection**. The shopper made the line, so the owner sees it rather than makes it.

## What Changed

| Where | Change |
| --- | --- |
| `lib/spend/your-line.ts` | `CONNECTION_LABEL` and `OWNER_CONNECTION_LABEL`. `pickYourLine` also opens on a business the reader owns, when it has a counted line or a receipt waiting (order: the named business if it's the reader's in any way, then their own shopper lines, then owned with a line, then owned with one waiting). New `hasAnyOwnLine`, `receiptLineHref` (a waiting or counted receipt that joins the map), `parseReceiptParam` (UUID only) and `ownerConnections` (one per page, in order). |
| `lib/spend/silo-layout.ts` | `SiloBusiness` gains `isOwned` and `ownedPending`. `ownedPending` is true only when the business is owned, a receipt is waiting and nothing is counted there yet. An owned business ends its line in bright gold, like a shopper's own. |
| `lib/dashboard/receiptsToVerify.ts` | New `listingsWithReceiptsToVerify`: the owner's pages with another person's receipt waiting that will join the map (same filter as the to-verify count, plus not kept out). Review rows carry `listingId` and `joinsMap`. |
| `app/(public)/flow-map/page.tsx` | Signed in: reads the reader's own pages (`ownedListingIds`) beside their receipts, then which of them have a receipt waiting. A failed read just leaves the owner marks off. An owner's line also opens the map on Live. |
| `components/flow-map/silo/SiloScene.tsx` | The dashed line also draws for `ownedPending`. An owned line rests at the same brightness as a shopper's own (0.85). The You ring and tag stay shopper-only. |
| `SiloExperience.tsx`, `SiloPanels.tsx` | Screen-reader status says ", your business". The card says "This is your business." and, while one waits, "A shopper's receipt here is waiting for you. The line stays dashed until you approve it, and only you can see it." |
| Share page (`/account/receipts/[id]/share`) | **Make the Connection** is the main gold button under the heading, shown only when the receipt joins the map. The "See Your Line" text link is gone. Not Now carries `&receipt=<id>` on a new receipt. |
| Counted page (`/account/receipts/[id]/counted`) | Main button reads **Make the Connection**. |
| My Receipts (`/account/receipts`) | Waiting and counted rows that join the map get **Make the Connection**. The "Receipt Added" and "Receipt Updated" banners show the gold button when `?receipt=` names one of the reader's own receipts that joins the map. |
| `ReceiptSubmissionForm.tsx` | A fix-and-resend goes back to `/account/receipts?updated=true&receipt=<id>`, so the banner offers the line. |
| Review page (`/dashboard/receipts`) | A gold **See the Connection** for each page with a receipt waiting that joins the map, named after its page when there are several. Draws the dashed line in. |
| `ReceiptReviewRow.tsx`, `ReceiptReviewList.tsx` | After **Approve**, the notice adds **See the Connection** (solid line draws in) when that receipt joins the map. Not Ours has no link. |

## Privacy

- **Owner marks are worked out only for the reader's own page.** `isOwned` and `ownedPending` come from the signed-in reader's own listings. Nobody else, signed in or out, sees an owner mark or an owner's dashed line.
- **A link can't open someone else's line.** `?you=<listing id>` opens on that business only when it's the reader's own (as a shopper or owner). `?receipt=` is checked against the reader's own receipts before a banner offers anything.
- **No amounts and no shoppers as dots.** The owner's dashed line is one line from the Shoppers floor, the same as a shopper's. It never says who sent the receipt or for how much.
- **Kept-out receipts stay out.** A receipt with `aggregate_opt_out` never offers a line, never counts as waiting for the owner, and never draws.

## Checks

- `tests/connection-lines-320.test.ts` (new): the labels; owner marks only from the given ids and no dashed line once counted; owned lines in gold; `pickYourLine` with owned businesses (needs a line or one waiting, never someone else's, order); `hasAnyOwnLine`; `receiptLineHref` (kept out, no listing, needs a fix → none); `parseReceiptParam`; `ownerConnections`; source checks on the share page, My Receipts, the flow-map page, the waiting read, the scene and the review page.
- `tests/counted-receipt.test.ts` and `tests/your-line-298.test.ts` updated.
- `npx tsc --noEmit`, eslint on the changed files, `npx vitest run` (347 files, 6,858 tests pass).
- **End to end on local against staging (2026-12-05),** headless Chrome on Metal, desktop 1440×900 and phone 390×844. A temp shopper, the e2e owner and the E2E Fixture Owned Business, Collective and owner review switched on. No console errors in any step.
  1. **Shopper sends a receipt.** The share page's main gold button reads Make the Connection, and "See Your Line" is gone. The map draws the dashed line in: "Your receipt here is in review. Your line stays dashed until it's approved, and only you can see it." Not Now lands on My Receipts, whose "Receipt Added" banner and the row both offer the button.
  2. **Owner opens the review page.** One gold See the Connection. The map draws a dashed line into their business: "This is your business. A shopper's receipt here is waiting for you. The line stays dashed until you approve it, and only you can see it."
  3. **Owner approves.** The notice adds See the Connection. The line draws in solid and the links go from 1 to 2.
  4. **Shopper.** The counted page and the My Receipts row both offer Make the Connection. The map says "you shopped here".
  5. **Not Ours, then fix and resend.** The Not Ours notice has no link. Resend for Review lands on My Receipts with `?updated=true&receipt=<id>`, and the banner offers the line.
  6. **Nobody else sees owner marks.** Signed out, an admin and the shopper all get no owner mark on the business; only the owner does. A `?receipt=` naming someone else's receipt gives no banner button.
  7. **Reduced motion.** Two frames are identical, with no draw-in.
  8. **Phone.** Share page, My Receipts, the map (the "You" ring and card) and the review page.
  - **Cleanup:** the two test receipts, their files, the one spend event, the fixture's business node and the temp shopper were deleted. Staging counts are back to before the run (spend events 2, receipts 3, flow nodes 2, flow edges 1).

## Left As Is

- **Business-to-business lines** for owners: no real data yet, and it would need a migration.
- **No owner notice when an admin approves** a receipt after 7 days. The owner's line just turns solid.
- **The account panel's plain `/flow-map` link** is unchanged.
- **The to-verify email** already goes to the review page, which now has See the Connection.
- **Emails stay as approved** (2026-11-29). The counted email goes to the counted page, which has Make the Connection.
- A real iPhone check is the founder's.
