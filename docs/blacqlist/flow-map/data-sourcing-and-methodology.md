# Community Spend: Data Sourcing & Methodology

**Status:** current as of 2026-11-24 (ticket 279: photo required, who approves, freshness, §5.2 closed; only listed businesses count since 2026-11-13, Stages 2–4)
**Audience:** anyone who publishes, cites, or defends a BLACQList community-spend figure
**Companions:**
- [`flow-map-mvp-spec.md`](flow-map-mvp-spec.md) — what the feature is. This file is where the numbers come from and what they mean.
- **`/flow-map/methodology`** (`app/(public)/flow-map/methodology/page.tsx`) — the **reader-facing half of this file**. Same facts, plain language, no file paths, nothing softened. **The two move together:** a correction here that changes what a published figure means is not finished until the public page says it too. §5.1 and §5.2 both appear there, as section 8.

Every dollar figure the product publishes about community spend traces back through this pipeline. If a number cannot be located in this document, it is not a number we publish.

**Maintenance contract:** if the pipeline changes, this file changes in the same PR. The same rule `/how-ranking-works` carries, for the same reason: a methodology page that has drifted from the code is worse than no methodology page, because it is quotable.

---

## 1. The pipeline, end to end

Five stages. There is no batch job, no cron, and no materialized view anywhere in this path.

```
user submits receipt   →   owner/admin approves   →   spend_event   →   flow_nodes / flow_edges   →   published figures
(receipt_uploads)          (server action)      (one row)         (running totals)              (4 surfaces)
```

### Stage 1 — Submission

`lib/actions/spend/createReceiptSubmission.ts`. A signed-in user enters an amount, a purchase date, and either a directory listing or a free-text business name. A receipt image or PDF is **required** (ticket 162; JPEG / PNG / WebP / HEIC / HEIF / PDF, 10 MB cap). An older receipt saved without one needs one when it is corrected (`lib/actions/spend/updateReceiptSubmission.ts`).

| Field | Source | Notes |
|---|---|---|
| `amount_cents` | user-entered dollars | `Math.round(dollars * 100)`. Must be > 0. |
| `purchase_date` | user-entered | The date on the receipt, **not** the submission date. |
| `listing_id` | directory selection | Optional. Null when the user typed a business name we do not have. Such a receipt is kept but **cannot be counted** until it is linked to a listed business (Stage 2). |
| `aggregate_opt_out` | checkbox | Set at submission; can be changed until approval. See §5.2. |
| `status` | fixed | `'pending_review'`. |
| `client_idempotency_key` | client | `UNIQUE` — a duplicate submission returns "already submitted" rather than a second row. |

Nothing at this stage reaches any public figure.

### Stage 2 — Review (the business, or an admin)

`[Decision — founder, 2026-11-13]` (ticket 183): the business a receipt names verifies it from `/dashboard/receipts` (`lib/actions/owner/verifyReceipt.ts`, `lib/actions/owner/rejectReceipt.ts`). Admins review receipts for unclaimed businesses and anything a business hasn't reviewed in 7 days (`lib/actions/spend/approveReceipt.ts`, `lib/actions/spend/rejectReceipt.ts`). An owner can never verify their own receipt. Both paths write through `lib/spend/applyReceiptReview.ts`, which only changes a receipt that is still `'pending_review'`, so a receipt is counted once even if both press at the same moment. `receipt_uploads.verified_by_role` records which one did.

Owner review sits behind `FEATURE_OWNER_RECEIPT_REVIEW`. With it off, admins review everything. The public page says the business *or our team* can approve, and what an owner sees *when the business reviews* a receipt, so its wording holds either way (ticket 279).

Two outcomes:

- **Reject** — status becomes `'rejected'`. **No aggregate row is ever written.** A rejected receipt contributes nothing unless the shopper fixes it and sends it back, when it returns to `'pending_review'` and starts over.
- **Approve** — status becomes `'approved'` and the aggregate write happens synchronously, in the same request.

A receipt sitting at `'pending_review'` contributes nothing either. **Every published community figure is a figure about approved receipts only.**

**Only businesses on The BLACQList count.** `[Decision — founder, 2026-11-13]` (ticket 183): *"We can't allow any and every business receipt to be posted on the collective."* A receipt with no `listing_id` (the shopper typed a business we don't list) is never approved:

- `applyReceiptReview.ts` refuses it (`reason: 'unlisted'`, nothing written), so neither an admin nor an owner can approve it. It is excluded from the admin queue's default view and shown under "Waiting for the business".
- It stays `'pending_review'` for up to `UNLISTED_WAIT_DAYS` (90) days from upload (`lib/spend/unlisted.ts`). If the business joins in that window, the shopper edits the receipt, picks the listing, and the owner is emailed to verify it like any other.
- After 90 days it stops waiting and can no longer be edited. There is no cron: "stopped" is computed from `created_at` when the receipt is read, and the row keeps `status = 'pending_review'`, so it still counts toward nothing.
- No support post is offered for it; the shopper sees the invite-the-business prompt instead.

### Stage 3 — The spend event

One approved receipt produces exactly one `spend_events` row.

`spend_events` **has no `user_id` column, by design.** The link back to a person exists only as `receipt_upload_id`, and that link is severed on account deletion (§6). This is the table every community-wide total is summed from.

`city_id` is resolved at approval time from the linked listing's `city_id`. Before 2026-11-13 a receipt with no `listing_id` could be approved and got `city_id = null`; those rows are still in the table (see Stage 4). No new ones can be written.

### Stage 4 — The flow graph

`flow_nodes` and `flow_edges` are running totals, accumulated one approval at a time:

- a **business node** (`node_type = 'business'`, `entity_id = listing_id`)
- a **city node** (`node_type = 'city'`) when the listing has a city
- a **business → city edge** between them

`business → city` is the **only** edge the schema can express: `flow_nodes.node_type` has a `CHECK` permitting `'business' | 'city'` and nothing else. Any diagram implying business-to-business or city-to-city flow is drawing something the data does not contain.

**Historical spend events with no `listing_id` are excluded from every published figure.** Before 2026-11-13 an approved receipt with no `listing_id` produced a spend event but no node and no edge, and it counted toward the community-wide totals. `[Decision — founder, 2026-11-13]`: past unmatched spend is removed from the totals. The rows are not deleted; every public reader of `spend_events` now filters `.not('listing_id', 'is', null)` alongside `.eq('aggregate_opt_out', false)` (pinned by `tests/unlisted-wait.test.ts`). **Published totals dropped when this shipped, by an amount that has not been measured** `[Unknown]` — measure it read-only before citing a before/after.

The shopper's own total on `/account/receipts` still includes their past approved unmatched receipts; it is private and was never a community figure.

### Stage 5 — Publication

Four surfaces read these tables. All five read paths use the service-role client, and all five read `spend_events` through `readCountedSpend` (`lib/spend/counted-spend.ts`, ticket 278), which reads every row in pages. The hosted API cuts any one request off at 1,000 rows without an error, so a plain select would publish a total that is too low:

| Surface | File | Auth | Freshness | What it shows |
|---|---|---|---|---|
| `/flow-map` | `app/(public)/flow-map/page.tsx` | public | request-time | Community totals (from 5 receipts by 5 different people site-wide, with the latest list), every published business as a dot (totals from 5 receipts by 5 different people), top cities, and the latest five receipts by business and day, only at businesses that clear both bars |
| `/api/flow-map/summary` | `app/api/flow-map/summary/route.ts` | public | ISR, 1 hour | Same, as JSON, plus up to 50 edges |
| `/api/community-spend` | `app/api/community-spend/route.ts` | public | ISR, 1 hour | Community totals + top nodes, no edges |
| `/account/community-spend` | `app/account/community-spend/page.tsx` | signed-in | request-time | Community aggregates (not the viewer's own rows), top 8 each |
| `/` (homepage) | `app/page.tsx` | public | request-time | Community totals only |

`/api/flow-map/personal-impact` is a different thing entirely and is documented in §4.

---

## 2. What we count, and what we call it

### The definition

**One receipt, approved by the business it names or by an admin, is one unit of measured spend. It is counted once.**

A dollar enters this dataset when a person reports paying it to a Black-owned business and that receipt is approved. Nothing follows the dollar after that. What the business pays its supplier, its staff, or its landlord is not observed, not modeled, and not estimated.

So the figure we publish is a **one-hop total**: consumer → business, summed. It is not velocity, not a multiplier, and not a measure of how many times a dollar changed hands.

### Why we do not call it "circulation"

"Circulation" in economics means a dollar being re-spent — counted on each hop as it moves through a community. We measure one hop. Publishing a one-hop sum under a word that means multi-hop velocity overstates the finding, and it is the kind of overstatement that gets checked the first time the number matters.

The schema makes this concrete: it cannot represent multi-hop flow **even in principle**. `flow_nodes.node_type` carries a `CHECK` permitting `'business' | 'city'` and nothing else, so `business → city` is the only edge that exists (§1, Stage 4). There is no business-to-business edge to accumulate, because there is no business-to-business data. The Demo view's Follow a Dollar trail (ticket 249) is made-up sample data and reaches no figure.

**`[Decision — founder, 2026-08-16]`** Published figures are labeled for what they measure — *spent with Black-owned businesses*, *directed to Black-owned businesses*. **"Circulation" remains the mission language** in the product vision, the PRD, the pitch and the partner materials, where it describes what the platform is *for*. It does not label a number.

### The vocabulary, in one table

| Say this | Not this | Because |
|---|---|---|
| spent with Black-owned businesses | circulated | one hop, not velocity |
| reported spend | verified spend | the business or an admin approved a receipt; nothing reconciled it against a processor |
| tracked purchases | transactions | "transaction" implies a payment record we do not hold |
| businesses supported | businesses reached | we know money was reported to them, not what it did for them |

### The claim that is not ours

`PRD.md:66` and `product-vision.md:36` carry an external, third-party statistic about how long a dollar circulates in the Black community relative to other communities. That figure is **macro-economic research, not a BLACQList measurement**, and its sourcing has never been verified in this repo `[Unknown]`.

It must never appear beside one of our figures in a way that implies we measured it, and it should not be repeated in public materials until someone has traced it to a primary source. → **`[Needs professional review]`** for the sourcing question before it is used in press or partner materials again.

### What each published figure actually means

| Figure | Computed as | Excludes |
|---|---|---|
| Total dollars spent with Black-owned businesses | `SUM(amount_cents)` over `spend_events` where `aggregate_opt_out = false` and `listing_id IS NOT NULL` | Pending, rejected, opted-out, businesses not on The BLACQList |
| Tracked purchases | `COUNT(*)` of the same rows | Same |
| Unique businesses | `COUNT(DISTINCT listing_id)` of the same rows | Same (no row has a null `listing_id`) |
| Top businesses / cities | `flow_nodes` rows with `transaction_count >= 5` and 5 or more different people behind them (`readTopNodes`, `lib/spend/publishable-spend.ts`), ordered by `total_amount_cents`, limit 10 in the two JSON endpoints, 8 on the account page. `/flow-map` shows every business and 8 cities; the CSVs list them all, up to their cap | Anything under the threshold — **but not opted-out spend, see §5** |
| Edges | `flow_edges` rows with `transaction_count >= 5` and 5 or more different people behind that business and city together (`readTopEdges`), limit 50 | Same |

Three properties worth stating plainly, because each one is a way a reader could over-read a number:

1. **Amounts are self-reported.** The business or an admin looks at the receipt; nothing reconciles it against a payment processor. A figure here is "what the community reported and the business or our team accepted," never "what was transacted." When the business approves, it is confirming its own sale, not giving an independent check.
2. **Coverage is opt-in and partial.** This measures receipts people chose to upload. It is not a sample designed to represent anything, and it should never be extrapolated to total community spend.
3. **Totals are cumulative from launch,** not windowed. There is no date filter on any published total.

---

## 3. The privacy method

### The k-anonymity threshold

`AGGREGATE_MIN_TRANSACTIONS = 5` (`lib/spend/aggregate-privacy.ts`). `AGGREGATE_MIN_CONTRIBUTORS = 5` (same file, ticket 493, founder 2026-12-24). A named business, city or category appears beside a dollar figure only once 5 or more distinct transactions **from 5 or more different people** are behind it. The constants are interpolated into the on-page copy, so the numbers in the promise and the numbers in the query cannot drift apart. `tests/aggregate-privacy.test.ts` and `tests/five-people-493.test.ts` pin that on every surface.

**How people are counted (ticket 493).** `flow_nodes` and `flow_edges` count receipts only, so the people come from the receipts: `readCountedSpend` joins `receipt_uploads.user_id` and swaps each account for a number that means nothing outside that one read, so no account id leaves it. `publishableIds()` then says which businesses, cities and business-to-city pairs clear both bars, and totals are read only for those. Two limits: a person is an account, so one person with two accounts counts as two; and receipts whose account was deleted can't be told apart, so together they count as one person, which means a total can go away after someone leaves.

**What the threshold gates:** every figure that pairs a *name* with a *number* — the business tables, the city tables, and the edges.

**Lines on The Collective (ticket 250, founder 2026-11-21).** `/flow-map` draws a business's connection line from `LINK_MIN_TRANSACTIONS = 1` counted receipt, so a shopper sees their connection without waiting for four strangers. A line carries no amount and no count, and every linked business under the threshold is drawn at one size, so nothing drawn encodes a sub-threshold amount. `buildSiloBusinesses` zeroes `amountCents` and `transactionCount` (and drops amount ordering) for any business that doesn't clear both bars before the rows leave the server; the card says "Receipts are counted here. The total shows once 5 different people have one." What a 1-receipt line does disclose: that someone had a receipt approved at that business, and the ticker shows the business name with the day. No other surface (summary API, exports, community-spend) reads at the line bar; `tests/aggregate-privacy.test.ts` pins that. The reader's own receipts still in `pending_review` draw a dashed line on their own page only.

**Community-wide totals wait for the same bar (tickets 286 and 493).** Until 5 receipts from 5 different people are counted site-wide, Spent, Receipts and the Latest list are not published: `communityTotals()` in `lib/spend/aggregate-privacy.ts` returns `null` under the bar and every surface below uses it. `null` is "not published yet", never 0, and the two public JSON endpoints return `null` for those fields. The category totals on `/account/community-spend` are held with them, and each category also has to clear both bars on its own (ticket 493). So does a business before the Latest list names it (`latestPublishable`). What this does not fix: once totals show, someone watching them change, or subtracting the totals of single businesses, could still work out one receipt's amount, and the Latest list could tie it to a business and a day. The public page says both. Whether that fits the Privacy Policy is open. [Needs professional review]

### RLS posture

As of migration `20260815010000`, `spend_events`, `flow_nodes` and `flow_edges` have **RLS enabled and no SELECT policy at all**. Anon and authenticated clients get zero rows; the tables are readable only by the service role, server-side.

Before that migration all three carried `TO anon, authenticated USING (true)`, which meant the threshold was enforced in application queries over a table anyone could read around with the publishable key. `receipt_uploads` was never in that state — it has always been owner-only.

---

## 4. Personal impact is a separate pipeline

`/api/flow-map/personal-impact` and the personal panel on `/flow-map` do **not** read `spend_events`. They read `receipt_uploads` filtered to `user_id = auth.uid()`, because `receipt_uploads` is the only table in this system with a `user_id`.

Consequences, all of them intentional:

- Personal totals count **approved** receipts; pending receipts are surfaced as a separate count, not folded into the total.
- Personal figures carry **no threshold** — it is your own data, shown only to you.
- Personal figures **ignore `aggregate_opt_out`**. Opting out withholds your spend from community figures; it does not hide it from you.
- Personal and community numbers will not reconcile, and are not meant to.

---

## 5. Known gaps — read this before citing the opt-out

Two findings, both measured against `9e55a8e`. 5.1's data half is still open; 5.2 is closed. They are recorded here rather than left for rediscovery.

### 5.1 The opt-out does not reach `flow_nodes` or `flow_edges` — code fixed, existing totals not

`/flow-map` used to tell the community: *"Users can opt out of community aggregates at any time."*

**The defect, as it stood.** The opt-out was honored on `spend_events` — every community-wide total filters `.eq('aggregate_opt_out', false)` — and **not** on the flow graph. `approveReceipt.ts` upserted the business node, the city node and the edge without checking the flag, and neither `flow_nodes` nor `flow_edges` has a column to carry it.

So an opted-out receipt was excluded from the anonymous headline sums and **included** in the named per-business and per-city totals. That is the inverse of the intended protection: the opt-out failed in exactly the place where a name sits next to a dollar figure. On `/flow-map` the two rules render on one screen: the headline reads `spend_events` filtered, and the business list reads `flow_nodes` unfiltered.

The threshold still applied, so no single opted-out receipt was individually exposed. The gap was that opted-out spend was silently counted in a figure the user was told it would be withheld from.

**Half of this is now fixed.** Because `flow_nodes` has no opt-out column, the exclusion can only happen at write time, and `approveReceipt.ts` was the only writer `[Measured — repo grep of flow_nodes/flow_edges writers, 2026-08-16]` (since ticket 183 the single writer is `lib/spend/applyReceiptReview.ts`, which both the admin and owner actions call). Its step-4 guard now reads `if (spendEvent && receipt.listing_id && !receipt.aggregate_opt_out)`, so **no new opted-out spend enters the graph**.

**The other half is still open and is a GATE-DATA decision.** Node and edge totals accumulated before that guard landed still contain opted-out spend, and no code change corrects a stored sum. Until a recompute is approved and run, the named per-business and per-city figures on `/flow-map`, `/api/flow-map/summary`, `/api/community-spend` and `/account/community-spend` may include historical opted-out spend (the amount, and whether there is any, has not been measured). **Do not cite the opt-out as fully implemented on the strength of the code fix alone.**

### 5.2 "At any time" is not supported — the window closes at approval

**⚠ CORRECTED 2026-08-17.** The earlier text here said *"there is no code path anywhere in `app/`, `lib/` or `components/` that updates it."* **That was wrong.** `lib/actions/spend/updateReceiptSubmission.ts:110` writes `aggregate_opt_out`, and `app/account/receipts/[id]/edit/page.tsx` surfaces the checkbox pre-filled `[Measured — repo grep of every `aggregate_opt_out` writer, 2026-08-17]`. The claim was found stale while writing the public methodology page, which is the point of writing one.

What is actually true:

| Receipt status | Can the opt-out be changed? | Enforced by |
|---|---|---|
| `pending_review` | **Yes**, by the shopper, from Account → Receipts | the form; the write re-asserts `.eq('status', existing.status)`. A receipt that stopped waiting for an unlisted business (Stage 2) can't be edited |
| `rejected` | **Yes**, while fixing it. Saving sends it back to `pending_review` | same guard |
| `approved` | **No** — *"This receipt has been approved and can no longer be edited."* | the status guard in `updateReceiptSubmission.ts` |

So the flag is a **revocable preference until approval and a fixed fact after it**. The reason is sound and is stated in the action's own header: an approved receipt has already written a `spend_events` row and folded its amount into `flow_nodes` / `flow_edges`, so reversing it is a recompute, not a form write.

**Closed.** The Privacy Policy, the Terms and `/flow-map` once promised more than this ("at any time", "in your account settings"). All are corrected and `tests/opt-out-copy.test.ts` guards them.

**5.1 is a correction to make, not language to soften.** Its code half has landed (the write-time guard above). Its data half, recomputing existing node and edge totals, is a **GATE-DATA** decision of its own. It is open and has not been scheduled.

### 5.3 Node and edge upserts are not concurrency-safe

`upsertFlowNode` and `upsertFlowEdge` are read-modify-write: select the current total, add, write back. Two approvals touching the same node in the same instant can lose an increment. Nothing guards this today. At current approval volume it is unlikely; it is not impossible, and it is silent when it happens.

### 5.4 Freshness

| What | How old it can be |
|---|---|
| `/flow-map`, `/` and `/account/community-spend` | Computed when opened. `/flow-map` and `/` declare `revalidate`, but both build as dynamic (ƒ) because they read cookies, and neither caches its database reads `[Measured — next build, then three page loads each against a stand-in database, 2026-11-24]` |
| `/api/flow-map/summary`, `/api/community-spend` | `revalidate = 3600`: about an hour, or longer if nobody has asked for it lately |
| `/api/flow-map/export` (the CSV files) | `s-maxage=3600, stale-while-revalidate=86400` (`lib/spend/impact-report.ts`): usually under an hour, at most about a day |

Nothing here is real-time.

---

## 6. Retention and deletion

On account deletion (`lib/actions/account/deleteAccount.ts`):

- `receipt_uploads` rows **CASCADE** and are removed, along with the stored receipt images.
- `spend_events` **survive**, de-linked: `receipt_upload_id` is `ON DELETE SET NULL`. They carry no `user_id`, so what remains is an anonymous amount, date, listing and city with no path back to a person.

This is the behavior the Privacy Policy §7 states — contributed aggregates are not retroactively removed. It is a deliberate position, and it is the correct one to describe to a user asking what happens to their receipts: the receipts go, the anonymous dollar figure stays.

---

## 7. Provenance summary

| Claim | Source of truth |
|---|---|
| Only write path into the aggregate graph | `lib/spend/applyReceiptReview.ts` (called by `lib/actions/spend/approveReceipt.ts` and the owner's verify action) |
| Submission validation and limits | `lib/actions/spend/createReceiptSubmission.ts` |
| Schema, indexes, RLS | `supabase/migrations/20260511000001_receipt_community_spend.sql` |
| Current RLS posture | `supabase/migrations/20260815010000_spend_aggregate_rls_close_anon_read.sql` |
| Threshold constant and helpers | `lib/spend/aggregate-privacy.ts` |
| Guards on all of the above | `tests/aggregate-privacy.test.ts` |
| Deletion behavior | `lib/actions/account/deleteAccount.ts`, Privacy Policy §7 |
