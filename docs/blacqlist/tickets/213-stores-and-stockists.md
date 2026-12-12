# Ticket 213: Stores and stockists, added by the brand and reviewed

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #530 `37cbc37a` into `staging/shop`, 2026-12-11
**Depends on:** 211. Brand self-service needs 212. Until then, the founder adds stockists for unclaimed brands.
**Gates:** a migration (GATE-DATA), staging first with a down plan. `[Needs professional review]` Counsel should confirm how we name real retailers on stockist rows. There are no retailer APIs and no scraping.
**Decision record:**
- Founder, 2026-11-07: brand stockist lists come first.
- 2026-11-08, Q4 A: the brand or owner adds stockists, and the founder reviews them.
- The States board: after 90 days with no update, a row shows "Not updated in 3 months". "Tell us it's not there" turns the row's date amber for everyone until the brand updates it.

## Why

"Where to buy" is the core of the picked product page (S3 E) and of list results (S2 B). Each row needs a store, a source and a date.

## Scope

In:
- **Migration** `stores`:
  - `id`, `name`, `banner` (the chain name, if any);
  - `kind`, either `physical` or `online`;
  - `url`, for online stores;
  - `address`, `city`, `state`, `zip`, `lat`, `lng`;
  - `status`, either `active` or `closed`;
  - the audit fields.
  Physical stores are geocoded with the existing N7 geocoder when they're saved. A store is created the first time a stockist names it, and the same address isn't duplicated: there's a unique index on normalized address plus zip.
- **Migration** `stockists`:
  - `id`, `store_id`;
  - exactly one of `marketplace_product_id` or `directory_product_id`, enforced by a CHECK;
  - `status`: `pending`, `approved` or `declined`;
  - `brand_updated_at`, the date shown in "Reported by the brand · updated {date}";
  - `reported_missing_at`, which is set by a shopper report and cleared when the brand updates the row;
  - `submitted_by`, `reviewed_by`, `reviewed_at`, `source` (`owner` or `admin`), and the audit fields.
  - A unique index on store plus product.
- **Where stockists get added:**
  - an owner, under "Where to buy" on `/dashboard/products/[id]/edit`;
  - a claimed brand, on its brand card from 212;
  - the founder, in admin.
  Every new or changed row starts as `pending`.
- **Admin review** at `/admin/marketplace/stockists`. Approve or decline. Reviewing a row sets `brand_updated_at` to the date the brand reported it.
- **"Tell us it's not there."** A public POST sets `reported_missing_at`.
  - It's rate-limited per IP, using the existing limiter.
  - It stores no shopper data and keeps no list of reports.
  - The row stays, and shows the amber date for everyone.
  - The pending review queue shows the reported rows first.
- **Freshness in code.** A row is stale when `brand_updated_at` is more than 90 days old, or when `reported_missing_at` is set. Stale rows show the amber "Not updated in 3 months" or the reported state, as on the States board.

Out:
- Any public page. Those are 217 and 218.
- "Ask {store} to carry it", which is 217 and stores nothing.
- Emails to brands about reports. That's GATE-COMMS, and the founder follows up by hand for now.

## Built (2026-12-11)

- **Migration** `20261231000000_stores_stockists.sql`, staging only. The down block is in the file's header.
  - `stores.match_key` is a generated column: the address lower-cased, dots and apostrophes dropped, other marks to one space, plus the 5-digit zip (online: `url|` plus the url without scheme, `www.` or trailing slash). It has a unique index, so "725 PONCE de Leon Ave. N.E., 30306-1234" finds the store saved as "725 Ponce de Leon Ave NE, 30306". `storeMatchKey()` in code mirrors it and a migration test pins the two together.
  - `stockists`: the one-product CHECK, a unique index on store plus product, and a CHECK that an approved row has a date.
  - `stockist_product_owned()`: the seller product's listing is theirs (not deleted), or they hold the directory brand (212).
  - RLS: anyone reads approved rows on a product they can see. Owners read, add (pending, source owner, nothing reviewed) and remove rows on their own products. No update policy: review, Still There and shopper reports go through server code with the service role, after its checks.
- **Owner panel "Where to Buy"** on `/dashboard/products/[id]/edit` (physical products) and under each product on `/dashboard/brand/[brandId]` (212's page, heading now "Products, Prices and Stores").
  - Add a Store: In a Store (name, chain, address, city, state, ZIP) or Online (web address). New rows say "Waiting for Review".
  - **Changing** a row means Remove and add again, so the new row is pending.
  - **Still There** on a showing row moves its date to today and clears a shopper report. This is "the brand updates the row" from the Checks.
- **Admin** `/admin/marketplace/stockists`, linked from the admin Shop page and Brand Directory.
  - The queue shows reported rows that are showing first, then new rows. Approve sets `brand_updated_at` to the day the brand sent it, not the review day. Decline (or Take Down, on a reported row). Both are audit-logged.
  - No one approves a row they sent as an owner. Founder-added rows start pending too, and the founder may approve them.
  - Add a Store: any directory or Shop product.
- **"Tell us it's not there"** `POST /api/marketplace/stockists/[id]/report`, behind `marketplaceOpen`. One report per IP per row per hour, and 20 per IP per hour, then `429` with `Retry-After`. It writes only `reported_missing_at`, and only on an approved row the caller can see that isn't already reported. No public page calls it yet (217).
- **Freshness** `stockistFreshness()`: reported wins, else stale after 90 days. Labels "Not Updated in 3 Months" and "A Shopper Said It’s Not There".
- **Tests:** `tests/migrations/stores-stockists.test.ts` (6, real Postgres) and `tests/stockists-213.test.ts` (31), including 10 rapid reports from one IP: one write, then 429.
- `[Needs professional review]` Counsel should still confirm how real retailers are named on rows (store names and chains as the brand enters them) before 217 shows them.

## Checks

- A stockist with both product ids set, or with neither, is rejected by the CHECK.
- An owner can add stockists only to their own products, and a claimed brand only to its own. Both are enforced by RLS and in the service layer, with tests.
- Pending and declined rows never show publicly.
- A report on an approved row shows amber for an anonymous visitor on the next load, and clears when the brand saves the row again.
- Ten rapid reports from one IP produce one write and then `429`.
