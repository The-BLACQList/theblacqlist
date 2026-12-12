# Ticket 227: Seller orders, shipping, the Mail Order Rule clock and transfers

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged into `staging/shop` #522 (`27c7c7ab`), 2026-12-11; migration `20261228000000` applied to staging only
**Depends on:** 224, 226
**Gates:**
- No new table beyond 226. A cron entry in `vercel.ts`.
- Test mode until 229.

**Decision record:**
- Founder, 2026-11-13: "vendors are responsible for shipping and delivering products to customers". Each shop ships its part.
- BLACQList handles refunds up front and recovers them from the shop.

## Why

Sellers need one place to see what to ship, mark it shipped and get paid. The shopper needs the FTC Mail Order Rule protections without us chasing every order by hand.

## Scope

In:
- **Seller pages** at `/dashboard/orders`, as drawn on round 3 board R3-7:
  - tabs for To ship, Shipped and Cases;
  - each order shows the ship-by countdown, items, the ship-to address, a packing slip to print, the 8% fee line and the payout amount, and the transfer status: "Pays out when shipped", "Paying out {date}" or "Paid out {date}".
- **Mark shipped:** carrier (USPS, UPS, FedEx, DHL, Other) and a tracking number, both required for physical orders. This:
  - sets `shipped`;
  - emails the buyer with the tracking link;
  - makes the transfer `eligible` now, or at `shipped_at + 7 days` for a `new` seller.
- **Transfers** happen in a cron run (`app/api/cron/marketplace-transfers`, every 15 minutes). It:
  - finds `eligible` rows past `release_after` that aren't `frozen`;
  - calls `stripe.transfers.create` with `amount: transfer_amount_cents`, `destination`, `transfer_group` and `source_transaction` set to the charge;
  - uses the idempotency key `transfer:{seller_order_id}`;
  - records `transfer_id` and sets `paid`.

  Failures retry with backoff and alert the admin after 3 tries.
- **The ship-by clock,** in the same cron or a daily one. The FTC Mail Order Rule wants the delay notice before the promised date passes.
  - At ship_by minus 1 business day, the seller gets a reminder: ship, or set a revised date.
  - If the seller sets a revised date before ship_by, the buyer gets the delay notice at once, with the new date and **Cancel for a full refund**.
  - If ship_by passes unshipped with no notice sent, the delay notice goes to the buyer automatically that day, and the seller is emailed.
  - At ship_by plus 7 days, still unshipped: the seller's part is auto-cancelled, the buyer refunded for that part (228's refund path), the reservation restocked, and the seller's late count incremented. This is stricter than the Rule's 30-day implied consent, on purpose. `[Needs professional review]`

  The days are constants in `lib/marketplace/fulfilment.ts`, and the wording follows `shipping-and-delivery-policy.md` (220).
- **Delivered:** carrier delivery isn't tracked in v1. An order is marked delivered by the buyer, or automatically at ship date plus 14 days. That's used only for the case windows in 228.
- **Admin view** at `/admin/marketplace/orders`: search by ref, see the split and the transfer state, and freeze or unfreeze a seller's transfers, with each action written to the audit log.

Out:
- Buying labels and carrier tracking APIs, which would be a spend decision later.
- Partial shipments within one shop: v1 ships a shop's part at once.

## Checks

- **Unit tests for the business-day maths:** ship_by over a weekend, the reminder, the delay notice going out no later than ship_by, and the auto-cancel date.
- **In Stripe test mode:**
  - marking shipped on a trusted seller creates one transfer for the exact amount;
  - a second cron run creates no duplicate, because of the idempotency key;
  - a `new` seller's transfer waits 7 days. Use a clock override in tests.
- **A frozen seller** gets no transfer.
- **An unshipped order** at ship_by plus 7 days is refunded for that shop's part only, and the other shops' parts are untouched.

## Build Notes (2026-12-11)

- **Migration `20261228000000_fulfilment.sql`:**
  - `seller_orders` gains the clock and payout columns: `revised_ship_by`, `reminder_sent_at`, `delay_notice_sent_at`, `delivered_at`, `canceled_at`, `cancel_reason`, `refund_id`, `refunded_cents`, `transfer_attempts`, `transfer_retry_at`, `transferred_at`, `transfer_error`.
  - `transfer_status` gains `canceled`. Carrier and tracking have CHECKs.
  - `seller_status` gains `late_count`, `transfers_frozen_at` and `transfers_frozen_reason`.
  - Four functions, service role only: `ship_seller_order`, `set_revised_ship_by`, `cancel_seller_order` (refund recorded, stock back, late count on auto-cancel, order status) and `set_order_hold`.
  - The scope said "no new table beyond 226". There is none; these are columns.
- **Who may press what:** checked in the server actions with the signed-in user (seller owns the page, or shopper owns the order). The functions check the state rules again.
- **Sellers can't read `orders` under RLS** (226). Shop Orders reads the order reference and date with the service role, after the owner check. The ship-to address still comes through `seller_order_ship_to` on the session client.
- **Transfer idempotency differs from the scope above.**
  - The key is `transfer:{seller_order_id}:{attempt}`, not `transfer:{seller_order_id}`. Stripe replays a saved error for 24 hours under one key, which would block the backoff retries.
  - What stops a second transfer is the check before each create: Stripe's transfers for the order's `transfer_group`, matched on `metadata.seller_order_id`.
  - Each transfer carries `source_transaction` (the charge), so it never pays out funds that haven't settled to us.
- **Backoff:** 15 min, 1 h, 6 h, then daily. The admins get an email on the 3rd failure.
- **A seller without finished Stripe payouts** is skipped and checked again hourly. That doesn't count as a failure.
- **Clock emails are claimed before sending:** a timestamp is set only while it's empty, and cleared if the send fails. So each email goes once, and a failed one is retried on the next run.
- **Business days are Monday to Friday, Eastern.** Holidays aren't skipped in v1. A holiday ship-by date gets its reminder the business day before, as usual.
- **Strikes are not automated.** An auto-cancel adds to `seller_status.late_count`. A person decides on strikes from the admin view (223's strike flow).
- **Refunds:**
  - Items, shipping and tax for that shop's part only; the other parts are untouched.
  - The BLACQList keeps its fee and the card processing share (fees-and-payouts §7). The seller owes them, and the amount is in the `part_canceled` event. **Recovery from later payouts is ticket 228.**
  - If a part ships while its refund is going through, the order is held and the admins are emailed.
- **Stripe Tax:** check during the CLI test run that a partial refund reverses the tax in Stripe Tax reports.
- **Cron:** `/api/cron/marketplace-transfers`, every 15 minutes. It runs off the `cart` flag. The `vercel.ts` entry is commented out until the Shop goes to main (229); crons run only on production.
- **Packing slip:** `/packing-slip/[id]`, a bare page outside the dashboard frame so the printout carries only the slip. It has no prices.
- **`[Needs professional review]` (SH1):** the delay notice wording and the 7-day auto-cancel need counsel review before live (220).
- **Tests:**
  - `tests/fulfilment-227.test.ts`: 29 tests covering the dates, transfers, the clock and the buttons.
  - `tests/migrations/fulfilment.test.ts`: 8 tests on real Postgres.
