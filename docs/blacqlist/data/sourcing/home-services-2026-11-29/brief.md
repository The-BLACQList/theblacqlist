# Research brief: Black-owned home-services businesses (ticket 294)

The BLACQList is a directory of Black-owned businesses, pre-launch. We are adding home-services listings. Today the directory has **zero** listings in these categories, so every real, qualifying business is new — but still dedupe (below).

Research is **web-only and read-only**. Do NOT contact, email, call, message or submit a form to any business. Do NOT edit any file in any repo. Write only to your output files.

## What to find

Four kinds of business, mapped to these `category_slug` values (use exactly these):
| Kind | category_slug |
|---|---|
| House / office cleaning, maid, move-out, post-construction, janitorial | `cleaning-services` |
| Laundromat, dry cleaner, wash-and-fold, laundry pickup/delivery | `laundry-dry-cleaning` |
| Home organizer, closet/pantry organizing, decluttering, home staging | `organizing-staging` |
| TV mounting, home theater, smart-home/security/camera install | `smart-home-installation` |
| Landscaping, lawn care, hardscape, tree, irrigation | `landscaping-outdoor` |
| Handyman, closet system install, shelving, furniture assembly, general home repair | `home-repair-renovation` |

"Installation" quota = smart-home-installation + landscaping-outdoor + home-repair-renovation combined; spread across them.

## Evidence bar (strict — a false "Black-owned" is the worst outcome)

**Published (`status: "published"`, `_verified.confidence: "high"`) needs BOTH:**

1. **Black ownership** stated by at least one of: news/press article or profile; the business's own website/about page (e.g. "Black-owned", "Black woman-owned", owner identifies as Black/African American); a government or certification record that says Black/African American (e.g. MBE listing with ethnicity, NMSDC, a city "Black-owned business" program); a reputable curated list by a news outlet or city/chamber (e.g. Atlanta Journal-Constitution list, Black Enterprise, local Black chamber member directory with owner named).
2. **Currently operating**: dated activity in 2025 or 2026 (dated post, review, news, website copyright/booking active, Google/Yelp listing showing recent reviews). State the date you saw in the note.

**Draft (`status: "draft"`, `confidence: "medium"`)**: real and operating, but the only Black-ownership evidence is a self-listing on a Black-business directory (e.g. Official Black Wall Street, WeBuyBlack, Black Business Directory sites) or a Google/Yelp "Black-owned" attribute.

**Drop (do not include as a row; list in your dropped log with the reason)**:

- No Black-ownership evidence at all (guessing from photos/names is NOT evidence).
- "Minority-owned" / "BIPOC-owned" / "women-owned" without "Black".
- Black-led nonprofits, co-ops, workforce programs.
- Closed, temporarily closed, or no sign of activity since 2024.
- Unresolved negative press (fraud, lawsuits, licence revoked).
- Domains that look hijacked/spam.
- National franchises unless the local franchise owner is documented as Black (then name the location, e.g. "Molly Maid of South Atlanta").
- Anything already in `existing-listings.txt` (same name, slug or website domain).

## Row format

Write a JSON **array** of rows. Every key below must be present, in this order:

```json
{
  "name": "Exact business name as it brands itself",
  "slug": "lowercase-hyphen-name (no city suffix unless needed to avoid a clash with existing-listings.txt)",
  "tagline": "One plain sentence, <= 90 chars, says what they do and where.",
  "description": "2-3 plain factual sentences, >= 100 chars, from public info only: what they do, who owns/founded it, since when, area served. No hype words (premier, best, top-rated). No invented facts.",
  "listing_type": "business",
  "city_slug": "atlanta-ga",
  "category_slug": "cleaning-services",
  "location_type": "service_area",
  "status": "published",
  "is_featured": false,
  "ownership_label": "black_owned",
  "address_line_1": null,
  "city_text": "Atlanta",
  "state": "GA",
  "zip": null,
  "phone": null,
  "website_url": "https://...",
  "social_instagram": null,
  "cta_type": "book",
  "cta_url": "https://...",
  "price_range": null,
  "founded_year": null,
  "hours": [],
  "links": [],
  "_verified": {
    "on": "2026-11-29",
    "verdict": "open",
    "confidence": "high",
    "sources": ["https://ownership-source", "https://activity-source"],
    "note": "Black-owned: <who says so, which source>. Open: <dated activity seen>. <Anything not first-party, e.g. phone from aggregator.>"
  }
}
```

Rules:

- **location_type**: `service_area` for businesses that come to you (most cleaners, organizers, installers, mobile laundry) — then `address_line_1` and `zip` MUST be null (never publish a home address). `physical` only for a storefront (laundromat, dry cleaner, showroom) — then address + 5-digit zip are required and must come from the business's own site or a listing updated in 2025-26. `hybrid` if storefront + service visits.
- **city_text**: the city/town the business is based in (a suburb is fine, e.g. "Decatur"), `city_slug` = the metro it serves from the list you were given. `state` = 2-letter state.
- **phone**: only if shown on the business's own site or Google listing; otherwise null. Never guess.
- **website_url / cta_url**: own site only (or booking page). If no own site, null for website_url and set cta_url to the Instagram/booking link or null. `social_instagram`: the handle URL if found, else null.
- **cta_type**: one of `book`, `get-quote`, `call`, `contact`, `visit` (storefronts).
- **hours**: `[]` unless the own site lists them; then `{ "day": "monday", "open_time": "08:00", "close_time": "18:00", "is_closed": false }` per day.
- **price_range**: null unless published. **founded_year**: only if a source states it.
- Any field you filled from an aggregator or inference: say so in `_verified.note`. If a field is a guess, set it to null instead.
- Use verdict `"open"` for operating businesses.

## Method tips

Search patterns that work: "Black-owned cleaning company Atlanta", "Black woman-owned laundromat Houston", "Black-owned home organizer Chicago", "Black-owned landscaping company Dallas", "Black-owned handyman", "Black-owned TV mounting", news lists ("Black-owned businesses to support in <city> 2025"), city/county MBE directories, local Black chamber directories, Black Enterprise / Essence / local news profiles. Open each candidate's own site to confirm the ownership statement and activity.

## Outputs (write both, in your assigned directory)

1. `<group>-rows.json` — the JSON array of rows (published + draft).
2. `<group>-log.md` — a table per city: name | category | status | evidence summary | sources; then a **Dropped** table: name | reason. End with counts by city × category × status.

Quality over quantity: if a city genuinely has fewer qualifying businesses than the target, stop short and say so. Never pad.
