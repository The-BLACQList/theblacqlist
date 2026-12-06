# Ticket 324: Page Sections Follow the Category

**Status:** Merged #471 (`5e9d479e`) 2026-12-06 with the founder's OK. Code only, no migration.

## Why

On 2026-12-06 the founder asked for paying businesses to "choose from the 3 layout/hero header types, but the page is still adjusted to their business/category (menus where appropriate, etc.)".

Before this ticket the full page (chapters layout, tickets 204, 231, 233) did two things the ask rules out:

- **It named its sections the same way for everyone.** Visit, then "The Menu" for a restaurant and "What We Offer" for everyone else.
- **It only went to storefronts.** That meant business, restaurant and vendor; a professional or a creative kept the old page.

**Founder pick 3A (2026-12-06):**

- **Families:** the 26 category groups go into 11 families, and each family sets its sections and a suggested look.
- **Visit:** the section is named for how people get to the business.
- **Mixed groups:** follow the subcategory.

## The Table (3A)

| Family | Groups | Sections | Suggested Look |
|---|---|---|---|
| Food | food-dining | The Menu · Visit · Order | Big Cover |
| Shops | retail-gifts, fashion-apparel, books-publishing, agriculture-sustainability | What We Sell · Visit · Shop (Growth+) | Big Cover |
| Beauty | beauty-grooming | Services and Prices · The Work · Book · Visit | Photo First |
| Appointments | wellness-health, healthcare, pet-services, childcare-family, education-tutoring | Services and Prices · Book · Visit | Side by Side |
| Professionals | professional-services, legal-financial, technology, social-media-marketing, staffing-workforce | Services and Prices · How It Works · Team · Visit | Side by Side |
| Trades & Home | construction-trades, home-living, automotive, travel-transportation | Services and Prices · The Work · Visit | Side by Side |
| Creative Work | creative-media, arts-culture, photography-videography | The Work · Prices & Booking · Visit | Photo First |
| Event Services | events-entertainment (Event Services & Entertainment) | The Work · Packages · Book | Photo First |
| Community | spiritual-community | About · Gatherings · Visit | Big Cover |
| Creators | creators-influencers | The Work · Platforms · Partnerships | Photo First |
| Anything Else | everything not above | What We Offer · Visit | Big Cover |

**Visit is named for how people get there (`location_type`):**

| `location_type` | Nav | Heading | Buttons |
|---|---|---|---|
| physical, hybrid, empty | Visit | Hours and Location | Hours and Directions |
| service_area | Service Area | Service Area | See the Service Area |
| virtual, national | Shop Online | Shop Online | Shop Online |
| traveling | Find Us | Where to Find Us | Where to Find Us |

## Mixed Groups Follow the Subcategory

These subcategories leave their group's family. The list is my call from the prod category list of 2026-12-06; everything else follows its group.

| Subcategory | Group | Family |
|---|---|---|
| furniture-decor | Home & Living | Shops |
| beauty-supply | Beauty & Grooming | Shops |
| pet-supplies-accessories | Pet Services | Shops |
| car-dealers | Automotive | Shops |
| grocery-markets | Food & Dining | Shops |
| wine-beer-spirits | Food & Dining | Shops |
| pharmacies | Healthcare | Shops |
| composting-recycling | Agriculture & Sustainability | Trades & Home |
| eco-friendly-services | Agriculture & Sustainability | Trades & Home |
| tailoring-alterations | Fashion & Apparel | Trades & Home |
| authors-writers | Books & Publishing | Creative Work |
| self-publishing-services | Books & Publishing | Professionals |
| book-clubs-literary-events | Books & Publishing | Community |
| hotels-stays | Travel & Transportation | Anything Else |
| car-rental | Automotive | Anything Else |

When a listing's group can't be looked up, the listing type decides: a restaurant is Food, a professional is Professionals, a creative is Creative Work, a creator is Creators. Anything else falls to Anything Else.

## What Changed

| Where | Change |
|---|---|
| `lib/entity-page/category-sections.ts` (new) | The table above: `FAMILIES`, `SUBCATEGORY_FAMILY`, `familyFor`, `visitNames`, `galleryNames`, `sectionWords`. Also `PageLook` and `LOOK_NAMES` (1A: Big Cover, Side by Side, Photo First) for ticket 325. |
| `lib/entity-page/category-group.ts` (new) | `loadCategoryGroupSlug`: two plain lookups, the category and then its parent. It uses no self-embed, which breaks in PostgREST. Fail-soft: any error returns null. |
| `components/entity-page/chapters/live.ts` | `liveStorefrontPreset(entity, { groupSlug })` names the menu, gallery, Visit and Welcome chapters from the family and orders the middle chapters the family's way. Deals with no menu still read "Offers", and videos with no spare photos still read "Videos". New `listingFamily`. |
| `components/entity-page/chapters/model.ts` | `ChapterDef.jump`: the words on the buttons that jump to a chapter. `visitJump()` reads it. |
| `StorefrontChapters.tsx` | Visit, the menu and the gallery render in `data.chapters` order instead of fixed JSX order. The first interlude stays after Welcome and the second after the second middle chapter. Shop follows the menu. The hero's Visit button uses `visitJump`. Sample pages are unchanged (Visit, Menu, Gallery). |
| `ChaptersPage.tsx` | The quick bar's Visit button uses `visitJump`. |
| `lib/entity-page/chapters-eligibility.ts` | **Every type but events and jobs** can get the full page (it was business, restaurant and vendor). The plan, cover, 4 photos and description rules are unchanged. `chaptersMissing` and the strength meter hint follow, so a professional's editor now says what turns the full page on. |
| Listing route | Looks up the group only when the page renders chapters, then passes it to the preset. |
| Tests | New `tests/category-sections.test.ts`: all 26 seed groups are in exactly one family, the exceptions are real subcategories that change family, the suggested looks match the table, chapter names and order, Visit naming, and events and jobs stay out. `listing-chapters` and `full-paid-pages` are updated for Food's order and for professionals now getting the full page. |

## Sections With No Home Yet

The table names some sections that have no data of their own on a listing today. They stay inside the chapters that already show that data, so nothing on the page is empty:

| Section | Where it shows |
|---|---|
| Order (Food) | Visit's "Order On" band (order links) |
| Shop (Shops) | Growth+ only, and hidden while the Shop is closed (unchanged) |
| Book (Beauty, Appointments, Event Services) | The page's main button (Book) and the services chapter |
| How It Works, Team (Professionals) | Welcome (highlights marked as steps; the team) |
| Platforms (Creators) | More (social links) |
| Partnerships (Creators), Gatherings (Community) | The services chapter, under those names |
| About (Community) | The first chapter, named About |

## Who It Changes in Prod

**0 pages today.**

- **Read-only prod count, 2026-12-06:** 774 published business pages, 2 creative and 1 professional.
- **Eligibility:** no published page of any type meets Starter+, a cover, 4 approved photos and a description, so no page newly switches to the full page.
- **Effect:** the new order and names show only on Preview with `?layout=chapters`, or as owners upgrade and fill their pages.

## Safety

- **Not eligible:** pages that aren't eligible keep today's page exactly.
- **Flag:** `FEATURE_LISTING_CHAPTERS` is unchanged. `?layout=stack` still forces today's page.
- **Group lookup:** fail-soft; a failure falls back to the subcategory, then the listing type.
- **Hero:** the Storefront hero is still the only one on live pages. Ticket 325 adds the other two.
