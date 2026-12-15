# Shop Launch Runbook: The Shop + Habit Features

**Status:** ready to run once every Section 1 item is done. **Do not start without the founder's go on the day.**
**Plan:** Shop launch plan, Parts C and D (founder, 2026-12-15).
**Who:**
- **Software:** builds and checks the SQL and applies the migrations, only after the founder's explicit go that day. Then it runs every read-only check.
- **Founder:** gives each go, handles the Supabase backup, the Stripe dashboard and the Vercel settings, and decides on any rollback.

**Rollback:** see [rollback-plan.md](rollback-plan.md), "Pause the Shop". Every Shop and habit feature turns off with a Vercel setting. The migrations are never rolled back.

---

## 1. Before Launch Day: Every Item Must Be Done

**Founder and outside parties:**
- [ ] The attorney signs off the Seller Agreement, Buyer Terms, policies and privacy addendum, plus counsel packet A20–A23.
- [ ] The CPA signs off fees, tax and registrations. Stripe Tax is set up. C4 and C10 are answered.
- [ ] Stripe live Connect settings match test mode: Express, the payout-schedule lock, the platform profile and the statement descriptor.
- [ ] Insurance is bound.
- [ ] Scanii: the account is made and the keys are in Preview. The live check has passed (Section 6).
- [ ] The habit email copy is OK'd in `/admin/email-preview` (GATE-COMMS).
- [x] **The seller window is decided:** Sellers first (founder, 2026-12-15). See Sections 4a and 7.

**Software:**
- [ ] The final `SELLER_AGREEMENT_VERSION` PR is merged into `staging/shop`. While the version starts with `draft-`, Production can't sell or onboard sellers (`draftTermsBlockSelling()`).
- [ ] The legal page and privacy addendum PRs are merged (GATE-PUBLISH).
- [ ] The Privacy agent has reviewed the #543 lines, the My Stores line and the habit privacy lines: notification preferences and the send log.
- [ ] `main` is merged into `staging/shop` and CI is green. Nothing else merges into `main` until launch is done.
- [ ] **On the final build:**
  - the full 10-step rehearsal of ticket 229 and the sweep checks pass on the `staging/shop` Preview;
  - the report is written in the ops reports. The 2026-12-15 check is the template.
- [ ] **The launch SQL is built and proved** from the exact commit that will merge:

  ```sh
  git fetch origin && git switch --detach origin/staging/shop
  scripts/launch/shop-launch-sql.sh origin/main > /tmp/launch-day.sql
  scripts/launch/shop-migration-replay.sh /tmp/launch-day.sql   # must end "PASS: identical schema"
  shasum -a 256 /tmp/launch-day.sql                              # write it in the ops log
  ```

  As of 2026-12-15 (`b78da3b7`), the file holds **19 migrations**, from `20261221000000_directory_brands_departments` to `20270108000000_list_alerts`.
  - Every one only adds: new tables, new functions, and new columns with defaults.
  - On the 2 tables `main` already has: `marketplace_products` gets new columns and checks, and `moderation_queue` gets a wider type check.
  - Old `main` code runs unchanged on the migrated database, so the migrations go **before** the code merge.
- [ ] The current Production deployment id is recorded as last-known-good in the ops releases record.

## 2. Launch Day: Database (Founder Go 1)

1. **Founder:** "go for the Shop migrations".
2. **Founder:** saves a Supabase backup point (Dashboard → Database → Backups) and says it's done. **Software does not continue without it.**
3. **Software:** checks that `/tmp/launch-day.sql` still has the same sha256 as the one in the ops log, then applies it **as one request**.
   - **How:** wrap it as `BEGIN;` + the file + `COMMIT;` and send it to the Supabase Management API query endpoint for the prod project. This is the SQL-paste path in the ops runbook `apply-a-migration.md`. **Never `supabase db push`:** the migration ledger has known drift.
   - **Why it's safe as one transaction:** the file has no top-level `BEGIN`, `COMMIT` or `CONCURRENTLY`. The replay proves it the same way, with `psql -1`.
   - **If any statement fails,** the whole file rolls back and prod is left as it was. Stop and tell the founder. **Don't retry without a fix and a new go.**
   - The ledger (`supabase_migrations.schema_migrations`) is not written, the same as every migration since 20261119. Repairing it is a separate GATE-DATA decision.
4. **Software, read-only checks right after:**
   - every new table is present;
   - RLS is on for each new table;
   - the `product_variants_back_in_stock` trigger exists;
   - `marketplace_products` still has its row count from before;
   - `select count(*) from notification_prefs` is 0;
   - `/api/health` gives 200 on the live site, which is still on the old code.
5. **Founder OK:** load the ZIP table, `pnpm seed:us-zips --yes --production`. My Stores needs it.

## 3. Launch Day: Code (Founder Go 2)

1. **Founder:** OKs the PR `staging/shop` → `main`. It merges on green and Vercel deploys Production.
   - **The Shop flags are still unset, so they are closed:** the cart, the Shop pages, selling and the habit features are all off.
   - The `notify` and `marketplace-transfers` crons start and do nothing while their flags are closed.
2. **Software:**
   - checks that `/api/health` and the main flows give 200 through `vercel curl`;
   - reads the logs for 10 minutes, looking for 0 errors;
   - checks that `/cart` gives 404 and `/marketplace` shows the "The Shop Is Opening Soon" cover. The cover answers 200 by design (ticket 122).
3. **Software:** records the new deployment id as last-known-good with its fallback: the deployment from Section 1.

## 4. Launch Day: Stripe and Settings (Founder, in the Dashboards)

**Stripe, live mode:**
- **On the platform endpoint `/api/stripe/webhook`,** add `checkout.session.expired`, `charge.dispute.created`, `charge.dispute.updated`, `charge.dispute.closed`, `refund.created`, `refund.updated`, `refund.failed` and `charge.refund.updated`.
- **Register the Connect endpoint `/api/stripe/connect-webhook`** under "Events on connected accounts", with `account.updated`, `account.application.deauthorized` and `payout.failed`.

**Vercel, Production only.** See `environment-variable-checklist.md`, Group F2.

| Setting | Value |
|---|---|
| `STRIPE_CONNECT_WEBHOOK_SECRET` | the Connect endpoint's signing secret |
| `ORDER_LINK_SECRET` | 32 or more random characters, **new and different from Preview** |
| `TURNSTILE_SECRET_KEY` + `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | the live keys |
| `SCANII_KEY` + `SCANII_SECRET` | from the Scanii console |
| `EMAIL_PREFS_SECRET` | 32 or more random characters, **new and different from Preview** |
| `SENDER_POSTAL_ADDRESS` | the same as the launch emails |
| `CRON_SECRET` | already set; check that it's still there |

Redeploy Production after saving these. **Software:** checks that each one is set, without reading its value (`vercel env ls production`).

## 4a. Open Seller Setup (Founder Go 2b, Some Days Before Go 3)

Sellers first: sellers set up and get products approved while shoppers still see no Shop.
Go 1, Go 2 and Section 4 can run on this day. Go 3 follows once the first products are approved.

**Before:** Section 4 is done. The Connect webhook is needed for payouts to show as connected, and the Scanii keys are needed for digital files.

1. **Founder:** "open seller setup". Set `FEATURE_SELLER_SETUP=true` in Production, then redeploy.
   - Leave `FEATURE_CART` and `FEATURE_MARKETPLACE_OPEN` unset.
   - Production also needs the final `SELLER_AGREEMENT_VERSION`. While it starts with `draft-`, seller setup stays shut even with the switch on.
2. **Software, read-only:**
   - `/cart` still gives 404 and `/marketplace` still shows the Opening Soon cover;
   - a Growth owner's `/dashboard/products` shows the products page, not the cover;
   - the logs stay clean for 30 minutes.
3. **Founder:** a Growth owner signs in and sees Products, Sell in the Shop and Shop Orders in the page tools. They sign the agreement, connect payouts and send a product for review.
4. **Founder:** approves the first products in `/admin`. They stay out of sight until Go 3.
5. **Software:** notes each seller and approved product in the ops log. Go 3 is ready when the founder is happy with the first sellers.

**What sellers see:** the Shop pages aren't open, so the live product link is hidden. Shop Orders stays empty until Go 3.

## 5. Launch Day: Open (Founder Go 3)

1. **Founder:** "open the Shop". Set `FEATURE_CART=true` and `FEATURE_MARKETPLACE_OPEN=true`, then redeploy. Leave `FEATURE_SELLER_SETUP=true`.
2. **Software, read-only:**
   - `/marketplace` gives 200;
   - a product page and `/cart` load;
   - a signed-in member can reach the Seller Agreement step;
   - the logs stay clean for 30 minutes.
3. **Founder:** the first real order. Software follows it end to end, read-only:
   - paid;
   - the split matches the formula;
   - shipped;
   - the transfer goes out after release.
4. **Founder go:** "turn on habits". Only after the GATE-COMMS copy OK. Set `FEATURE_HABITS=true` and redeploy.
   - The cards show to members, and every email stays off until a member turns it on.
   - The first Weekly Edit goes the next Thursday at 8am local time, and only to members who opted in.
5. **Software:** notes each step in the ops log, status and next actions. It writes the launch summary for the founder.

## 6. Scanii Live Check (Preview, Before Launch Day)

Once the keys are in Preview:
- the staging test file `aed483b5` ("scorecard-test.pdf") is scanned `clean` within one cron run (15 minutes or less);
- an EICAR test file is flagged, stays unbuyable, and raises an admin alert.

Until this passes, no digital product can be bought.

## 7. Decided: Sellers First (Founder, 2026-12-15)

Sellers can set up before shoppers can buy. A separate switch, `FEATURE_SELLER_SETUP`, opens the seller side on its own:
- `sellingOpen()` in `lib/marketplace/sellerAccess.ts` is on when seller setup is on, **or** when the cart and the Shop pages are both on. The final Seller Agreement is needed either way.
- `isShopSelling()` in `lib/marketplace/purchasable.ts` is unchanged: the cart **and** the Shop pages. So shoppers still see and buy nothing.
- **Covered by seller setup:** the Seller Agreement, payouts, Shop Orders, the product editor, uploads, media, proof photos and sending for review.
- **The Opening Soon cover** (`proxy.ts`, ticket 308) lifts from `/dashboard/products`, `/dashboard/sell`, `/dashboard/orders` and `/packing-slip` while seller setup is on (`opensEarly` in `lib/features/opening-soon.ts`). `/dashboard/services` stays covered.
- **e2e:** `e2e/seller-setup-only.spec.ts`, run by hand against a server in that mode.
- **Still needs the Shop pages:** services, public product pages, Saved Lists, My Stores and the cart.

How it runs on the day: Section 4a.

## 8. If Something Goes Wrong

| What | Do |
|---|---|
| The launch SQL fails | It has already rolled back. Stop, then fix, rebuild and replay. A new go is needed. |
| The merged code errors | The founder rolls back to the last-known-good from Section 3. The migrations stay; the old code runs on them. |
| Checkout, pricing or legal problem | `FEATURE_CART=false` |
| Payout problem | `SHOP_PAYOUTS_PAUSED=true` |
| Seller setup problem before Go 3 | `FEATURE_SELLER_SETUP=false` |
| Habit emails misfiring | `FEATURE_HABITS=false`. The one-click unsubscribe keeps working. |
| A Shop migration is faulty in use | `rollback-plan.md`, Scenario B, with the founder. Don't drop Shop tables: paid orders and the money ledger live there. |
