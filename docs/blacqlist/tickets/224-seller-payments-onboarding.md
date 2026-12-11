# Ticket 224: Seller payments onboarding: Stripe Connect, seller agreement, INFORM

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged into `staging/shop` #519 (1ec24e73), 2026-12-11; migration `20261225000000` applied to staging only
**Depends on:** 221. 220 provides the Seller Agreement text; a draft version is fine in test mode.
**Gates:**
- A migration (GATE-DATA), staging first.
- Test mode only until go-live (229). The Stripe Connect platform application is the founder's (GATE-SPEND); test-mode Connect works without it.
- No env var holds a secret beyond the existing Stripe keys. Connect webhooks need a second endpoint secret: name it, and the founder sets it.

**Decision record:** founder, 2026-11-13. Each shop gets its share minus 8%. The vendor is responsible for shipping. Payouts go through Stripe.

## Why

Sellers have to be paid without BLACQList holding bank details. Stripe Express-style accounts do KYC, 1099-Ks and payouts. The INFORM Act also requires us to collect and verify high-volume sellers.

## Scope

In:
- **Migration `seller_accounts`:** 221 already creates a minimal table: `listing_id` (unique), `stripe_account_id` (unique), `charges_enabled`, `payouts_enabled`, `details_submitted` and timestamps, with owner read under RLS. The purchasable view reads `charges_enabled` and `payouts_enabled`. This ticket adds the remaining columns with `ADD COLUMN IF NOT EXISTS` and does not recreate the table. The full set:
  - `listing_id` (unique), `stripe_account_id`;
  - `charges_enabled`, `payouts_enabled`, `details_submitted`;
  - `requirements jsonb`, `disabled_reason`;
  - `agreement_version`, `agreement_accepted_at`, `agreement_accepted_by`;
  - `contact_email`, `contact_phone`;
  - `inform_status` (`not_required`, `required`, `verified`, `suspended`), `inform_verified_at`, `inform_certified_at`;
  - `sales_12m_count`, `revenue_12m_cents`, and timestamps.

  RLS lets the owner read their own row. Every write goes through the service role.
- **Onboarding on the dashboard** at `/dashboard/sell`, as drawn on round 3 board R3-5. The steps:
  1. Seller Agreement: show the text with a version, then "I agree". This records the version, time and user.
  2. Payouts with Stripe: create the connected account, with `controller` settings for Express-style dashboard access and Stripe-owned losses set to the application per our recovery model (counsel and Stripe settings confirm). Send the seller to an Account Link, with return and refresh routes. Set the payout schedule to weekly on creation (`settings.payouts.schedule.interval = 'weekly'`, `weekly_anchor = 'monday'`; founder 2026-11-15, see `fees-and-payouts.md` section 9).
  3. Shipping profile (221).
  4. Return policy default.
  5. First product (222).

  A status card shows: "In review: your first 3 products", or "Payouts paused: Stripe needs {requirement}".
- **Express dashboard link** ("See payouts"), using a login link.
- **Connect webhooks** go on a second endpoint, `app/api/stripe/connect-webhook/route.ts`, with the same idempotency as `app/api/stripe/webhook/route.ts` (`stripe_events_processed`, `failed_webhooks`). It handles:
  - `account.updated`, which syncs capabilities and requirements; losing `payouts_enabled` drops the seller's products from the view;
  - `account.application.deauthorized`;
  - `payout.failed`, which emails the seller.
- **INFORM:**
  - A nightly job (a `vercel.ts` cron, route under `app/api/cron/`) recomputes `sales_12m_count` and `revenue_12m_cents` from `seller_orders` (226).
  - A seller crossing 200 sales and $5,000 becomes `required`. We verify bank and tax ID from Stripe's verified account data, and the seller confirms contact details. Ten days without completion means `suspended`.
  - The seller certifies yearly.
  - Sellers over $20,000 a year get the disclosure block on product pages (217).
  - Thresholds and wording follow `inform-act-compliance.md` (220).
- **Seller email:** "Payouts are set up", and "Stripe needs more information".

Out:
- Transfers (227) and payment acceptance (226).
- Non-US sellers. v1 is US only.

## Checks

- With the Stripe CLI in test mode, an onboarding flow with a test account reaches `charges_enabled` and `payouts_enabled`, and the seller's approved product appears in the view. When `account.updated` disables payouts, it disappears.
- A new test connected account has a weekly payout schedule on Mondays, and the seller can't switch it to daily from the Express Dashboard.
- Connect webhook replays are idempotent: the same event twice is processed once.
- A seller can't onboard for a listing they don't own, and a listing below Growth sees an upgrade prompt.
- The INFORM job flags a seeded seller at 200 sales and $5,000, and doesn't flag one at 199 sales.

## Build Notes (2026-12-11)

- **New env var:** `STRIPE_CONNECT_WEBHOOK_SECRET`, the signing secret of a second Stripe webhook endpoint at `/api/stripe/connect-webhook` with "Events on connected accounts" on. It listens for `account.updated`, `account.application.deauthorized` and `payout.failed`. Without it the route returns 400. The platform webhook and its secret are unchanged.
- **Stripe Accounts v2:** Stripe refuses v1 `accounts.create` for new Connect platforms. New sellers are made with `stripe.v2.core.accounts.create` (Express dashboard, US, the platform collects fees and covers losses, card payments plus transfers, a contact email is required). The same `acct_` id then works with v1 for retrieve, Account Links, login links, the payout schedule update, delete, and the v1 `account.updated` events. Checked in test mode on 2026-12-11.
- **Payout schedule:** weekly on Monday, set on every Start or Continue so a failed first update fixes itself.
- **Test mode only:** Set Up Payouts refuses on a live key until 229.
- **Where:** `/dashboard/sell` (Growth and Premium pages; Free and Starter see an upgrade card) has 5 steps: Seller Agreement, Payouts With Stripe, Shipping, Return Policy, First Product. A status card shows what Stripe still needs, and See Payouts opens the Express Dashboard. The nav link shows only while the cart flag is on.
- **INFORM:** the nightly `/api/cron/inform` (06:00 UTC, `0 6 * * *`) is off while `FEATURE_CART` is off. A seller needs details at 200 sales and $5,000 in any 12-month window in the last 24 months. After 10 days without details, selling is suspended. Details are certified again yearly. The $20,000 disclosure shows on product pages. Sales come from `seller_orders` (226): paid, partially refunded and refunded orders count, canceled fulfilment does not, and the value is items plus shipping. Until 226 adds the table, the job counts zero.
- **Seller emails (6):** Payouts Are Set Up, Stripe Needs More Information, A Payout Did Not Reach Your Bank, We Need Your Seller Details, Please Check Your Seller Details (yearly) and Your Shop Sales Are Paused. All preview on `/admin/email-preview`. A disconnected Stripe account shows on the sell page; it has no email.
- **Seller Agreement:** the page shows `docs/blacqlist/legal/marketplace/seller-agreement.md`, made into `lib/marketplace/sellerAgreementText.ts` by `scripts/marketplace/gen-seller-agreement.ts` (a unit test fails on drift). The draft says "The BLACQList" for the brand and names BLACQList, LLC. Draft notes and blanks show as labelled pills until 220 is final.
- **Checks:** unit tests in `tests/seller-payments-224.test.ts`, `tests/connect-events-224.test.ts` and `tests/connect-webhook-224.test.ts`; migration tests in `tests/migrations/seller-payments.test.ts`; `e2e/seller-onboarding.spec.ts` (agreement, shipping, returns, Stripe onboarding opens with a weekly Monday account, Starter upgrade card), 2/2 locally against staging. CI doesn't run it.
- **Founder steps (test mode):**
  1. Add the Connect webhook endpoint on the staging Preview and set `STRIPE_CONNECT_WEBHOOK_SECRET` for Preview.
  2. Stripe needs a protection bypass to reach the Preview.
  3. In Connect settings, stop Express sellers from changing their payout schedule.
  4. Fill in the platform profile.
  5. Finish one hosted onboarding with Stripe's test values and check that payouts turn on.
