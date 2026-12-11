# Ticket 360: Bring Your Shopify Products, a one-time import into the Shop

**Phase:** V1.5 · **Priority:** P1 · **Status:** Ready
**Depends on:** 221 (import columns), 222 (product editor and photo pipeline), 223 (review queue), 355 (photo slots).
**Gates:** no migration beyond 221. Behind `FEATURE_CART`, like the rest of the seller product screens. Shop code goes to `staging/shop`, never main.
**Decision record:** founder, 2026-12-11: "I like the import option… We want to make this task as easy as possible". Shopify Collective isn't used. See `design/marketplace-workshop-2026-11.md` § Shopify.

## Why

Many owners already keep their products in a Shopify store. Typing them in again is the biggest reason a seller would put off listing in the Shop. An import puts their products into our own catalog, so they sell through our one cart and Stripe checkout, with the same photo rules and review as every other product.

Shopify Collective can't do this for us. It only shares products into another Shopify store, which then has to sell through Shopify checkout and pay the supplier from Shopify Payments. That would make BLACQList a reseller with a second checkout (see the workshop doc).

## Scope

In, on the owner dashboard Products page, Growth and up (storefronts are Growth-only, ticket 105):

- **A "Bring Your Shopify Products" card** beside Add a Product, with two ways in:
  - **Paste Your Shopify Link,** the easy path.
    - We read the store's public catalog at `https://{store}/products.json?limit=250&page=N`.
    - That gives title, `body_html`, vendor, product type, tags, options, variants (option values, SKU, price, `requires_shipping`) and images with position.
    - **Ownership:** the link's domain must match the website on the owner's claimed listing, or be the `*.myshopify.com` domain that site redirects to. Otherwise the import still runs, but each product is held for founder review with "Store link doesn't match your page".
    - A store behind a password page, or one that answers anything but JSON, shows "We Couldn't Read That Store. Upload Your Shopify CSV Instead."
  - **Upload Your Shopify CSV**, the file from Products → Export in the Shopify admin.
    - Columns read: `Handle`, `Title`, `Body (HTML)`, `Vendor`, `Type`, `Tags`, `Option1–2 Name/Value`, `Variant SKU`, `Variant Price`, `Variant Requires Shipping`, `Image Src`, `Image Position`, `Image Alt Text`, `Status`.
    - `Variant Inventory Qty` is read where the file has it.
    - Rows group by `Handle`. The file cap is 5 MB.
- **Pick:**
  - a checklist of what was found, every item ticked, capped at 250 products per import;
  - a count line: "[48] Products Found · [3] Need a Look";
  - "Need a Look" covers products with a third option (we take 2, per 222), a price of 0, or no photo.
- **Import as drafts**, `source = shopify`, with `external_id`, `external_handle`, `source_url` and `imported_at` from 221:
  - **Descriptions:** HTML cleaned to plain text, with paragraphs and line breaks kept.
  - **Variants:** price in cents, SKU, `product_variants.external_id`. `stock_mode` comes from the CSV quantity when present; otherwise it's left for the owner.
  - **Photos:**
    - Downloaded from `cdn.shopify.com` only, then put through the 222 pipeline (`lib/security/file-signature.ts`, `lib/media/provenance.ts`, `prepareImage`). Only the prepared copy is stored; `product_images.source_url` records where it came from.
    - Photo verdicts follow 222/355: fully AI-made photos are dropped, with the reason shown, and AI-edited ones go to Styled.
    - The owner assigns the Main and Real slots in the editor (355).
  - **Digital:** a product whose variants all have `requires_shipping = false` comes in as a digital draft that still needs its file.
- **Finish each draft in the 222 editor.** Each product shows a "Finish Setting Up" list:
  - set the stock (a number or Unlimited);
  - pick a shipping profile;
  - check the Main and Real photos;
  - attest the photos are real, one attestation per import covering each image row, stored on each row as the 221 CHECK requires.

  It can't be submitted for review until that list is done.
- **Review:** 223 as written: the founder reviews each new seller's first 3 products, then spot checks.
- **Re-import:** matches on (`listing_id`, `source`, `external_id`). It updates drafts in place, adds new products as drafts, and never changes a product that's in review or approved. Those show "Already in Your Shop".

Out:
- Live auto-sync of stock and prices. That needs a Shopify app, and Shopify's rules send sales-channel apps to Shopify checkout; check before starting.
- Shopify Collective.
- Etsy, Square and WooCommerce. A later ticket can add them as more sources through the same adapter shape (`lib/marketplace/import/{source}.ts` returning one `ImportedProduct[]`).

## Copy

Title Case. Never "verified" and never "all". No em dashes or parentheses.
- Card: "Bring Your Shopify Products" · "Already selling on Shopify? Bring your products over in a few minutes. They come in as drafts, so nothing goes live until you finish each one."
- Buttons: "Paste Your Shopify Link", "Upload Your Shopify CSV", "Import [48] Products".
- Help line under the CSV button: "In Shopify, go to Products, then Export, and choose CSV for Excel or Numbers."

## Security

- **The store link is fetched on the server, so guard it like any outbound fetch of a user-given URL:**
  - https only;
  - the resolved address must not be private, loopback or link-local;
  - no redirects except to `*.myshopify.com` or the same domain;
  - 10 s timeout, 5 MB per page, at most 20 pages.
- Images are fetched only from `cdn.shopify.com`, with the existing upload size limits.
- One import per listing at a time. Rate limited per owner, using the existing limiter.
- Parsed text goes through the same zod schemas as the 222 editor. Nothing from Shopify is rendered as HTML.

## Checks

- Unit tests for the `products.json` parser and the CSV parser, using saved sample files in `tests/fixtures/shopify/`:
  - variants;
  - 3 options, which gives Need a Look;
  - HTML descriptions;
  - a product with no images;
  - a digital product;
  - CSV rows grouped by `Handle`.
- Unit tests for the URL guard: private IP, http, an off-domain redirect.
- Re-import test: same file twice, no duplicates; an approved product is untouched.
- E2E on the `staging/shop` Preview: an owner uploads a 3-product CSV, the products appear as drafts, one is finished and submitted, and it shows "In Review".
