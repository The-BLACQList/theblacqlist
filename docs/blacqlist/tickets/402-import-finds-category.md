# Ticket 402: Import Finds the Category

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #641 `632ba7d2`
**Depends on:** 396, 397, 398 (the site read, the AI fill pass, the review rows).
**Gates:** `FEATURE_IMPORT_FULL_FILL`. No migration.
**Decision record:** founder, 2026-12-18, after the Preview walk. The import left Brown Sugar Babe (body oils, perfume oils, merch) on Cafes & Coffee. Founder: "We should be able to land on this by looking at products and website information."

## Root cause

The import never set or suggested a category. Cafes & Coffee was the category the staging test page was created with, and owners had no way to change the category of a published page.

## Founder picks

- **Owner Picks It.** The review sheet shows a Category row. The owner ticks it, and it saves along with the other rows.
- **Products + Site Text.** The import reads up to 30 product names and the site's schema.org type, ranks categories by rules, then makes one AI pick from the top candidates.

## Scope

- **Products** (`lib/import/products.ts`):
  - A Shopify store is recognised by the generator meta, `Shopify.shop =` or `//cdn.shopify.com/`.
  - It then reads `/products.json?limit=30` through `safeFetch` (`readShopifyProducts` in `lib/import/siteImportCore.ts`):
    - only within robots.txt and the time left
    - only JSON from the same origin
    - never throws
  - It keeps the name and type of each product. Prices, descriptions and photos are never read.
  - On other sites, a Shop or Store link is now one of the extra pages (`morePages.ts`, kind `shop`), within the existing cap.
- **schema.org type:** `readSite` keeps the JSON-LD `@type` (other than Organization or Corporation) as `schemaType`.
- **Rules ranking** (`lib/import/categoryFromSite.ts`):
  - **Votes:** each product, product type, the name, the About and each line of site text votes through `searchGuide`. Product types count most, by how many products carry them.
  - **Boost:** a specific schema.org type (CafeOrCoffeeShop, Bakery, HairSalon and others) adds a boost.
  - **Candidates:** up to 6 subcategories, best first. Groups and Creators categories are never offered. The page's current category is always among them.
- **Sorting guide:** "body oil", "body scrub" and "perfume" now point to Bath & Body.
- **AI pick:** made inside the existing fill pass (`SITE_FILL@2`), with no new call.
  - The prompt lists the candidates as C1–C6 and the products as information only.
  - The answer's `category` must be one of those codes or null. A bad value drops only the category.
  - When the pass gives no pick, the rules leader is used only if it clearly leads (score ≥ 3 and at least twice the next).
  - Only the import runs this. Services Found (401) doesn't.
- **Review row** (`fillRows`):
  - Label "Category", showing the found name and "Now: {current}" (or "No category on your page now").
  - Note: "From your products and site."
  - It sits on the Basics card.
  - **Ticked by default** only when the page has no category, or sits on a group or retired category. Unticked when the page already has a subcategory.
  - No row when the pick equals the current category, and none on creator pages.
- **Save** (`updateCategoryAction`, `lib/actions/dashboard/updateCategory.ts`):
  - Flag-gated and owner-only.
  - Accepts any active subcategory outside Creators.
  - Rejects creator and job pages.
  - Updates `category_id` only.
  - Revalidates the public page and the owner editors.
  - Page addresses don't include the category, so links keep working.
- **Events:** `site_import_saved` gains a `category` count. The category name is never sent.

## Deviations from the plan

- The row reads "Now:" (the existing row convention), not "Was:".
- The test page isn't moved to a group on staging, because a trigger keeps published pages off groups. The walk sees the row unticked and ticks it.
- Creator pages get no row.

## Tests

`tests/import-category-402.test.ts` (26 tests):

- **Products:** Shopify detection; the 30 cap with no markup, prices or descriptions; junk input; robots and time limits; non-JSON or off-origin responses; the shop page link; `schemaType`.
- **Ranking against the seed tree:**
  - Brown Sugar Babe's real 30 products rank Bath & Body first, as a clear leader, with Cafes & Coffee absent.
  - A coffee menu ranks Cafes & Coffee first, and a Bakery schema type ranks bakeries first.
  - Every slug in the schema map exists.
  - No groups or Creators categories are offered, and the current category is kept.
- **Fill pass:**
  - A listed code maps to its category; bad or missing codes drop alone.
  - The prompt lists candidates and products, and says null without candidates.
  - The product list stays ≤ 1,200 characters and the whole prompt stays within its bound.
- **Row:** default ticks; none when the category is the same; none on creator pages.
- **Action:** the owner's move writes only `category_id`; it refuses a page that isn't theirs, no session, a group, a retired, a Creators or a made-up category, a creator page, and the flag off.

## Preview walk

On staging page Brown Sugar Babe (website brownsugarbabe.com, now Cafes & Coffee):

1. Run the import and get the Category row "Bath & Body", with "Now: Cafes & Coffee", unticked.
2. Tick it and save. The page moves to Bath & Body.
