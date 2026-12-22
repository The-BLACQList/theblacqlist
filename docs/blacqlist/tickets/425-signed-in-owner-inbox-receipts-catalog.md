# Ticket 425: Signed-In Refresh, Owner Messages, Receipts, Products and Services

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #680 `e080c764` 2026-12-22 (flag off in prod)
**Depends on:** 420, 423.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

These pages reuse the Inbox, List and Forms templates.

## Scope

1. Messages reuse 420's Inbox.
2. Receipts use `ListRow`.
3. Products and Services list and editor pages use `DataTable` or `ListRow`, and `FormSection`. The raw status at `dashboard/services/page.tsx:171` becomes a `StatusPill`.
4. Edit Product uses "Sold By" for the place picker, an Optional mark, hints under labels, a checklist that says Done or Missing, and More Options as a disclosure (U14, W04, W05).

## Build Rules

From the plan's numbered rules: 18, 19, 25–31, 35.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-425-…` covers phone and desktop.

## As Built (2026-12-22)

All of it is behind `FEATURE_SIGNED_IN_REFRESH`. Each of the nine pages branches on the flag after its data load, so the old JSX is untouched. `ReceiptImageButton` only gains optional props (`alt`, `ariaLabel`, `className`).

- **Messages:** `components/signed-in/inbox/OwnerMessagesView.tsx`, on 420's `InboxList` and `InboxThread`.
  - Unread counts ride in the tab name ("Customers · 2 New"), never a gold badge.
  - `Composer` gains the owner's quick and saved replies. A chip fills the box and never sends.
- **Receipts:** `components/signed-in/owner/OwnerReceiptsView.tsx` and `OwnerReceiptList.tsx`.
  - View Receipt, Approve and Not Ours are Secondary and named for their receipt.
  - The photo's alt text is "Receipt from {Place}, {Amount}, {Date}".
- **Product and service lists:** `components/signed-in/owner/CatalogListView.tsx` on `DataTable`, with phone cards that keep every column.
  - The status is a `StatusPill` in Title Case.
  - Prices show cents when there are some ("$24.99"). The old pages still round to the dollar.
- **Editors:** `ProductEditor.tsx` and `ServiceEditor.tsx`, sharing `CatalogEditorParts.tsx` and `CatalogEditorFrame.tsx`. Same field names and server actions as the old forms.
  - "Sold By" for the place picker, hints under labels, Optional marks, and More Options as a disclosure that opens when one of its fields has an error.
  - Before You Publish says Done or Missing for each item, then Status and the page's one Primary.
  - After a refused save, focus moves to the error summary. A price that isn't a number is refused in words instead of saving as no price.
  - The photo stays a link field, because the server only takes a URL.

### Bug Found and Fixed: Picks Lost After a Refused Save

React resets a form after `<form action={fn}>` runs. Text boxes come back, but selects and radios fall back to what they first showed. In the new editors, a refused save cleared Sold By, turned Draft back into Active and reset the shipping choice, so a draft could have been published by accident.

`components/signed-in/kit/submitKeeping.ts` sends the same data from `onSubmit`, which skips the reset. The two editors and the Not Ours form use it. Any later form with selects or radios held in state should too.

### Tests

`tests/signed-in-owner-425.test.ts`, 42 tests: the flag branch on each page, the brand name and colour rules, messages, receipts, lists, editors, error wording, prices and `submitKeeping`.

### Walk (`qa/walk-425-2026-12-22`, local next dev on staging data)

- **Flag on, ALL PASS:** Empty, Thin and Filled, each at 320, 390 and 1440.
  - Checked: one h1, no sideways scroll, nothing under 12px, targets of 44px or more, every field named, no raw statuses, no gold on the page, at most one Primary.
  - Flows at 390: nothing filled in, an error under More Options, a bad price, picks kept after both refusals, create a draft, edit it, quick reply and Send, Not Ours.
  - Approve was not pressed, because it writes spend events.
- **Flag off, ALL PASS:** the HTML is identical to origin/main for all 15 page and account pairs at 390.
