# Research Brief: Black-Owned Medical Practices (Ticket 295)

The BLACQList is a directory of Black-owned businesses, pre-launch. We are adding medical practices. Today the directory has only 11 healthcare listings (Atlanta, Chicago, Houston), and every healthcare subcategory is empty. Every real, qualifying practice is new, but still dedupe (below).

Research is **web-only and read-only**. Do NOT contact, email, call, message, book with, or submit a form to any practice. Do NOT edit any file in any repo. Write only to your output files.

## What to Find

**Black-owned practices**: a clinician who owns or founded their own practice, or a Black-owned independent pharmacy. Use exactly these `category_slug` values:

| Kind                                                                                                 | category_slug                                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Family medicine, internal medicine, concierge / direct primary care                                  | `primary-care-physicians`                                                                                                                                       |
| OB-GYN, dermatology (medical), cardiology, endocrinology, allergy, podiatry, other MD/DO specialists | `specialty-medicine`                                                                                                                                            |
| Pediatricians                                                                                        | `pediatric-healthcare`                                                                                                                                          |
| Dentists, orthodontists, pediatric dentists, periodontists                                           | `dentists`                                                                                                                                                      |
| Optometrists, ophthalmologists                                                                       | `vision-optometry`                                                                                                                                              |
| Urgent care clinics                                                                                  | `urgent-care`                                                                                                                                                   |
| Psychiatrists, psychologists, licensed counselors / therapists (LPC, LCSW, LMFT)                     | `mental-behavioral-health` (at merge, counseling-only practices were moved to `mental-health-therapy`, where search already sends "therapist" and "counseling") |
| Virtual-only practices (no office)                                                                   | `telehealth-services`                                                                                                                                           |
| Independent pharmacies                                                                               | `pharmacies`                                                                                                                                                    |

Spread each city across the kinds. Aim for a mix like: 2 primary care, 2 specialty (OB-GYN is in demand), 1 pediatrics, 2 dental, 1 vision, 1 mental health, 1 pharmacy. Fill from whatever kinds actually qualify.

**Not in scope (drop):**

- Doctors employed by a hospital system, university, FQHC, or a large group or chain, even if the doctor is Black. The business must be Black-owned.
- Med spas, cosmetic-only or aesthetics clinics, IV drip bars, wellness coaches, doulas, chiropractors, massage. Those belong in other categories.
- Nonprofits and community health centers.

## Evidence Bar (Strict: a False "Black-Owned" Is the Worst Outcome)

**Published** (`status: "published"`, `_verified.confidence: "high"`) needs ALL THREE:

1. **Black ownership** stated by at least one of:
   - a news or press article or profile;
   - the practice's own website or about page ("Black-owned", "Black woman-owned", or the owner identifies as Black or African American);
   - a government or certification record that says Black or African American;
   - a curated list from a news outlet, magazine or city that names the clinician AND the practice (e.g. Black Enterprise, Essence, local news "Black doctors / Black-owned practices" lists, VoyageATL/VoyageLA-style interviews where the owner says they are Black).

   The practice must be owned or founded by that person: "founder", "owner", or "Dr. X opened X Practice in 2015".

2. **Real, active clinician:** an **active NPI** in the public NPPES registry that matches the clinician's name, specialty and city (or the practice's organization NPI). Use the helper given in your prompt. Put the NPI number in the note. If you can reach the state licensing board lookup without a login or CAPTCHA, also record "license active". If not, just say "NPI checked".
3. **Activity in 2025-26:** dated reviews, posts, news, a live online booking page, or a dated site update. State the date you saw in the note.

**Draft** (`status: "draft"`, `confidence: "medium"`): real and active (NPI active plus some 2025-26 sign), but the only Black-ownership evidence is one of these:

- a self-listing on a Black-doctor or Black-business directory (e.g. Black Doctors USA, Black Doctors Database, ByBlack, WeBuyBlack, Official Black Wall Street);
- a Google or Yelp "Black-owned" attribute;
- an Instagram bio only.

**Drop** (do not include as a row; list in your Dropped table with the reason):

- No Black-ownership evidence at all. Guessing from photos, names or HBCU degrees is NOT evidence.
- "Minority-owned", "BIPOC-owned" or "women-owned" without "Black".
- No NPI found, or the NPI is deactivated.
- Any public licensing-board discipline, malpractice or fraud news, or exclusion from Medicare/Medicaid that you come across.
- Closed, retired, moved out of the metro, or no sign of activity since 2024.
- Domains that look hijacked or spammy.
- Anything already in `existing-listings.txt` (same name, slug or website domain).

## Row Format

Write a JSON **array** of rows. Every key below must be present, in this order:

```json
{
  "name": "Exact practice name as it brands itself",
  "slug": "lowercase-hyphen-name (add a city word only if needed to avoid a clash with existing-listings.txt)",
  "tagline": "One plain sentence, <= 90 chars, says what they do and where.",
  "description": "2-3 plain factual sentences, >= 100 chars, from public info only: what the practice does, who owns or founded it (name + credential, e.g. 'Dr. Jane Doe, MD, a board-certified OB-GYN'), since when, area served. No hype words (premier, best, top-rated, leading). No medical claims or outcomes. No invented facts.",
  "listing_type": "business",
  "city_slug": "atlanta-ga",
  "category_slug": "dentists",
  "location_type": "physical",
  "status": "published",
  "is_featured": false,
  "ownership_label": "black_owned",
  "address_line_1": "123 Main St, Suite 200",
  "city_text": "Atlanta",
  "state": "GA",
  "zip": "30303",
  "phone": "404-555-0100",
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
    "sources": ["https://ownership-source", "https://activity-source", "NPPES lookup url"],
    "note": "Black-owned: <who says so, which source, date>. NPI: <number>, active, <taxonomy>. Open: <dated activity seen>. <Anything not first-party, e.g. address from NPPES.>"
  }
}
```

Rules:

- **location_type**:
  - `physical` for an office, clinic or pharmacy. Then `address_line_1` and a 5-digit `zip` are required, from the practice's own site or its NPI LOCATION address, and the two must agree. If they don't agree, use the own site and say so.
  - `virtual` for telehealth-only practices with no office; `service_area` for home-visit or mobile practices. In both cases `address_line_1` and `zip` MUST be null.
  - `hybrid` for an office plus telehealth if you want to flag it; the address is still required.
  - Never publish a home address. If the only address is clearly a residence, use `virtual` or `service_area` with nulls.
- **city_text**: the city or town the practice is in (a suburb is fine, e.g. "Decatur"). `city_slug` = the metro from your assigned list. `state` = 2-letter state.
- **phone**: only from the own site, Google listing or NPI LOCATION record. Format `404-555-0100`. Otherwise null. Never guess.
- **website_url / cta_url**: own site or booking page only (Zocdoc or the practice's own patient portal booking page is fine for `cta_url`). If there is no own site, set website_url to null.
- **cta_type**: one of `book`, `get-quote`, `call`, `contact`, `visit`. Use `book` when there is online booking, else `call`.
- **hours**: `[]` unless the own site lists them. Then one object per day, with **day as a number, 0 = Sunday ... 6 = Saturday**: `{ "day": 1, "open_time": "08:00", "close_time": "17:00", "is_closed": false }`. 24-hour `HH:MM`. Closed days: `"is_closed": true` with `open_time`/`close_time` null.
- **price_range**: always `null` (put insurance or self-pay notes in the description only if the own site states them).
- **founded_year**: an integer, only if a source states it; else null.
- Any field you filled from an aggregator or NPPES: say so in `_verified.note`. If a field is a guess, set it to null instead.
- Use verdict `"open"`.

## Method Tips

- Search patterns that work: "Black-owned dental practice Atlanta", "Black woman OB-GYN owns practice Houston", "Black pediatrician opens practice Detroit", "Black-owned pharmacy Memphis", "Black psychiatrist private practice Chicago".
- News lists also work: "Black doctors to know in <city> 2025", "Black-owned businesses <city> health". So do local Black business journals and magazines, local NMA (National Medical Association) chapter and NDA (National Dental Association) member spotlights, Black Enterprise, Essence, Blavity, VoyageATL/VoyageHouston/etc. interviews, and city "Black-owned business" programs.
- Open each candidate's own site to confirm ownership ("founded by", "owner"), the office address and recent activity. Then run the NPI lookup.
- Watch for practices that were bought by a larger group: drop those.

## Outputs (Write Both, in Your Assigned Directory)

1. `<group>-rows.json`: the JSON array of rows (published + draft). Validate that it parses.
2. `<group>-log.md`: a table per city (name | category | status | evidence summary | sources), then a **Dropped** table (name | reason). End with counts by city × category × status, and the number of searches you ran.

Quality over quantity: if a city genuinely has fewer qualifying practices than the target, stop short and say so. Never pad.
