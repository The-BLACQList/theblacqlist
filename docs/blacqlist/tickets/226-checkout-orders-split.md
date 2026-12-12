# Ticket 226: Checkout, stock reservation, sales tax and the order split

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged into `staging/shop` #521 (`757b085d`), 2026-12-11; migration `20261227000000` applied to staging only
**Depends on:** 221, 224, 225
**Gates:**
- A migration (GATE-DATA), staging first.
- Stripe test mode only. Live mode is 229.
- Stripe Tax must be enabled on the account, with a head-office address and registrations set. Enabling it in test mode is fine. Live registrations are the CPA's call (220).

**Decision record:**
- Founder, 2026-11-13, picks 1 to 3. One payment. Each shop gets its share minus 8%. Checkout happens on BLACQList only.
- Fee D1, 8%.

## Why

This is the money path. It has to be exact, idempotent and fail closed.

## Scope

In:
- **Migration:**
  - `orders`: `id`, `public_ref` (short, unguessable), `profile_id` (nullable for guests), `email`;
  - `stripe_checkout_session_id` (unique), `stripe_payment_intent_id`, `transfer_group`;
  - `currency`, `items_cents`, `shipping_cents`, `tax_cents`, `total_cents`;
  - `shipping_name`, `shipping_address jsonb`;
  - `digital_consent_at`, `terms_version`;
  - `status` (`pending`, `paid`, `partially_refunded`, `refunded`, `canceled`), and timestamps.
  - `seller_orders`: `id`, `order_id`, `listing_id`;
  - `items_cents`, `shipping_cents`, `tax_cents`, `fee_bps`, `fee_cents`, `stripe_fee_share_cents`, `transfer_amount_cents`;
  - `transfer_status` (`held`, `eligible`, `paid`, `reversed`, `frozen`), `transfer_id`, `release_after`;
  - `fulfillment_status` (`to_ship`, `shipped`, `delivered`, `canceled`, `digital_ready`), `ship_by`;
  - `carrier`, `tracking_number`, `shipped_at`.
  - `order_items`: a snapshot of the product title, variant label, unit price, quantity, `product_kind`, and the image path at purchase.
  - `order_events`: an append-only log.
  - `processed_checkout_sessions` is optional. Idempotency can ride on the unique session id instead.
  - **RLS:**
    - A buyer reads their own orders and items.
    - A seller reads their own `seller_orders` and the items, plus only the shipping name and address of orders containing their items.
    - Writes go through the service role.
- **`reserve_stock(p_session text, p_lines jsonb, p_expires timestamptz)`,** a SECURITY DEFINER function with a fixed `search_path`, following the definer-hardening tests.
  - In one transaction it locks the variant rows (`FOR UPDATE`), checks `quantity - active reservations >= n` for tracked variants, and inserts the reservations.
  - If any line fails, it raises, and nothing is reserved.
  - Its partners are `commit_reservation(p_session)`, which decrements `quantity`, and `release_reservation(p_session)`.
- **`POST /api/checkout`.** It takes the cart and runs these steps:
  1. Re-reads the cart through 225 and the purchasable view. If anything changed, it returns 409 with the removed list, and the cart page shows it.
  2. Creates a pending `orders` row and its `seller_orders` rows, with the split pre-computed.
  3. Opens a Stripe Checkout Session with `mode: 'payment'`, following `lib/stripe/jobPostingCheckout.ts`, and sets:
     - line items per variant, with `product_data`, the tax code from the department (physical goods default, digital `txcd_10000000` family; the CPA confirms);
     - one shipping line item per shop with tax code `txcd_92010001`;
     - `automatic_tax: { enabled: true }`;
     - `shipping_address_collection` set to US only, but only when the cart has a physical item;
     - `consent_collection.terms_of_service: 'required'`, with `custom_text` that includes the digital download consent from `digital-products-policy.md` when a digital item is present;
     - `payment_intent_data.transfer_group` set to the order id;
     - `payment_intent_data.statement_descriptor_suffix: 'SHOP'`, so the charge reads "BLACQLIST* SHOP" (founder, 2026-11-14). The account's shortened descriptor `BLACQLIST` is set in the Stripe Dashboard;
     - `metadata.purpose = 'order'` and `metadata.order_id`;
     - `expires_at` 30 minutes out;
     - `customer_email` when signed in.
  4. Calls `reserve_stock` with the session id. If it fails, it expires the session and returns 409.
  5. Returns the session URL.
- **The webhook.** In `lib/services/billing/webhookHandlers.ts`, `handleCheckoutSessionCompleted` gets a `purpose === 'order'` branch, next to the job-posting branch. It:
  1. Re-fetches the session with expanded line items and `total_details`.
  2. Reads amounts from Stripe (`amount_total`, `amount_subtotal`, `total_details.amount_tax`, `amount_shipping`).
  3. Writes the address and email, commits the reservations, and marks the order `paid`.
  4. Finalizes the split with the Stripe fee from the balance transaction, allocated to shops by their share of `total_cents` minus tax.
  5. Sets `ship_by` from processing days in business days, or `digital_ready` plus a 3-day `release_after` for digital.
  6. Emails the buyer and each seller.

  `checkout.session.expired` releases the reservations and cancels the pending order. The same event twice does nothing extra.
- **Fee maths** live in `lib/marketplace/fees.ts`: `MARKETPLACE_FEE_BPS = 800` and `splitOrder()`.
  - Everything is in integer cents.
  - The fee is computed per shop on items plus shipping, with tax excluded, rounded half up.
  - The Stripe fee is allocated pro rata, with the last shop taking the remainder so the sum is exact.
  - The fee base follows `fees-and-payouts.md` (220) and the CPA's answer. It's a single constant to change.
- **Pages:**
  - the order confirmation at `/orders/{public_ref}`, which also serves as the signed guest link, as drawn on R3-3;
  - the checkout cancel return goes back to `/cart`.
- **Emails:**
  - to the buyer: an order confirmation with each shop's part, and links to digital downloads;
  - to the seller: a new order with the items, ship-to and ship-by.

Out:
- Transfers, shipping updates and refunds (227, 228).
- Saved cards and Link. Stripe Checkout handles payment methods.

## Checks

- **PCI scope stays SAQ A (2026-11-15):** card details are only ever entered on Stripe's hosted Checkout page (redirect to `session.url`, as Plans and Job Posting do today). No `ui_mode: 'embedded'`, no Stripe Elements or Stripe.js card fields, and no card numbers sent through our servers or the API. Any change here moves the PCI questionnaire (SAQ A-EP or D) and needs the founder's OK first.
- **`splitOrder` unit tests:**
  - 1 shop;
  - 3 shops;
  - a $0.01 rounding edge;
  - a digital-only order;
  - free shipping;
  - fee plus Stripe fee plus transfers plus tax equalling `amount_total` exactly.
- **`reserve_stock` concurrency test** in `withScratchDb`: 2 sessions race for the last unit; one wins, and the other gets an error with no partial reservation.
- **Webhook tests:**
  - the same `checkout.session.completed` twice gives one order, one commit and one set of emails;
  - `expired` releases stock.
- **A Stripe CLI run** on staging with a 3-shop cart:
  - one charge;
  - three `seller_orders` with the right amounts;
  - tax present for a registered test state;
  - stock decremented once.
- **Fail closed:** if the session amount doesn't match the pre-computed order, the order is flagged, no transfer becomes eligible, and an admin alert is sent.

## Build Notes (2026-12-11)

- **Tables:** `orders`, `seller_orders`, `order_items` and `order_events` (append only), with RLS: a shopper reads their own order, and a shop owner reads their own part and its items. The ship-to address reaches a shop only once paid, through `seller_order_ship_to`. Every function is service role only: `reserve_stock`, `commit_reservation`, `release_reservation`, `mark_order_paid`, `cancel_pending_order`.
- **Fees follow `docs/legal/fees-and-payouts.md` §3, not the wording above:**
  - The 8% is on items plus shipping, rounded half up.
  - Each shop's share of Stripe's fee is the fee × (its items + shipping + tax) ÷ the whole charge, rounded half up.
  - The platform covers or keeps the rounding remainder.
  - Transfer = items + shipping − 8% − fee share, never below $0. Tax is never transferred.
  - Code is `lib/marketplace/fees.ts`.
- **Check Out (`POST /api/checkout`):**
  - It re-reads the cart. Any change, or any notice, answers 409 `CART_CHANGED` with the fresh cart, and nothing is written.
  - It writes the pending order, then opens the hosted session (idempotency key `order-{id}`), then holds the stock. If the stock is gone, the session is expired, the order canceled, and the answer is 409 `SOLD_OUT` with the fresh cart. A Stripe failure deletes the pending order.
  - Checking out again ends the shopper's earlier pending session first, so its holds don't count against them.
- **Consent is on our cart page, not Stripe's `consent_collection`:**
  - The Terms box, plus the digital box when the cart has a download. The order stores `digital_consent_at` and `terms_version`.
  - Stripe's page repeats the digital line above the Pay button.
  - `consent_collection` would need a Terms URL set in the Stripe Dashboard, and it can't carry the digital wording.
- **Card only** (`payment_method_types: ['card']`). A card payment is settled when `checkout.session.completed` arrives, so there are no delayed methods to wait on. Saved cards and Link are out of scope.
- **Holds:** the session lasts 31 minutes (Stripe's minimum is 30), and stock is held 15 minutes past that.
- **Tax codes, pending CPA:**
  - Physical items: `txcd_99999999` (general tangible goods) for every department.
  - Digital: `txcd_10000000`.
  - Shipping: `txcd_92010001`.
  - Every line is tax exclusive.
- **Webhook:**
  - `checkout.session.completed` (purpose `order`): every Stripe read first, then the checks, then `mark_order_paid`, which returns false on a redelivery. Emails go out only on the call that returned true.
  - The checks: each Stripe line against its order line, currency, subtotal, line tax against session tax, total, the charge against the parts, and the shipping state against where each item ships. A mismatch never stops the order. The order is held, its payouts frozen, and an admin emailed (fail closed).
  - The actual fee is the `stripe_fee` part of the balance transaction.
  - `checkout.session.expired` frees the holds and cancels the order if it is still pending.
  - A payment that lands after its order was canceled is recorded and held for review. Its stock is not taken again.
- **Ship-by** is the shop's longest processing time across the items in the order (3 business days when unset), counted Monday to Friday from the Eastern date. Holidays are not skipped yet.
- **Digital parts** become `digital_ready` with `release_after` 3 days after payment. The download button comes in 228; the order page says "Your digital items are ready."
- **Emails:**
  - shopper: "Thanks for Your Order {ref}";
  - each shop: "New Order {ref}", with the ship-to address and ship-by date;
  - admin: "Order {ref} Is Held for Review".
  - Previews are on `/admin/email-preview`.
- **Order page:** `/orders/{BQ-XXXXXXXX}`, signed in, read through RLS. While the webhook is on its way, it shows "Finishing Your Payment" and refreshes itself. Stripe's cancel returns to `/cart`.
- **Guest checkout (follow-up, 2026-12-11, needed by 229 step 1):**
  - Signed out, Check Out works when `ORDER_LINK_SECRET` (32+ characters) is set. Unset, it still says "Sign In to Check Out".
  - The browser's cart is priced fresh (`quoteLines`). The order has no `profile_id` and an empty `email` until Stripe's page collects one; the webhook fills it in.
  - Every link to a guest order carries `?t=`, an HMAC of its `public_ref` (`lib/marketplace/orders/guestLink.ts`): Stripe's return, the receipt and every later email. The order page, downloads and the buyer buttons accept it in place of a sign-in.
  - The token opens guest orders only. A signed-in shopper's order still needs their sign-in, so a forwarded email opens nothing.
  - The order page sends no referrer, so the token never reaches a carrier's site. Back from Stripe, the browser's cart keeps only its saved-for-later lines.
  - Guest checkouts are limited to 10 per IP per 10 minutes, since each one holds stock.
  - Not done: attaching guest orders to an account made later with the same email.
  - Tests: `tests/guest-link-226.test.ts`, `tests/checkout-route-guest-226.test.ts`, plus guest cases in `checkout-226` and `buyer-protection-228`.
- **Not done yet (Stripe test account):**
  - Stripe Tax has no head office set, so session create is expected to fail until the founder adds one.
  - There is no webhook endpoint for staging yet (completed + expired).
  - The Stripe CLI run with a 3-shop cart waits on both.
- **Checks:**
  - unit tests: `tests/fees-226.test.ts`, `tests/checkout-226.test.ts` and `tests/order-webhook-226.test.ts` (consent, cart changed, sold out, session params, duplicate event, mismatch and ships-to holds, expired);
  - migration tests: `tests/migrations/orders.test.ts`, including two checkouts racing for the last units;
  - e2e: `e2e/cart.spec.ts` now checks that Check Out stays locked until the Terms box is ticked. 2/2 pass locally against staging.
