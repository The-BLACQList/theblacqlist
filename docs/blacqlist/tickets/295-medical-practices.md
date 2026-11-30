# Ticket 295: Black-Owned Medical Practices

**Status:** Merged #432 (`27460ee`), live on staging and prod 2026-11-29. No migration. 55 seed rows (31 published, 24 draft), plus 11 existing healthcare rows moved into subcategories in the corpus (5 of them needed a DB move). **Drafts pass (2026-11-29):** Merged #434 (`b7cad5f`), applied on staging and prod 2026-11-29: 5 drafts published, 1 removed, now 54 rows (36 published, 18 draft).

## Why

On 2026-11-29 the founder asked to "seed some actual black medical professionals across the US for The BLACQList. Research and get what information you can." Before this ticket the corpus had 11 healthcare listings, all on the parent Healthcare category; every healthcare subcategory (Primary Care, Dentists, Vision, Urgent Care, Mental & Behavioral, Specialty, Telehealth, Pharmacies) and Pediatric Healthcare had no rows.

**Founder picks (2026-11-29):**

- 13 live cities only.
- Doctors (primary care and specialists), dentists and eye doctors, pediatricians, independent pharmacies and licensed mental health practices.
- About 10 per city, about 130 in total, no padding.

The bar is stricter than 294: a published row also needs an active NPI in the public NPPES registry, and a Black doctor employed by a hospital or group does not count. The business must be Black-owned.

## What Changed

| #   | Where                                                                       | Change                                                                                                                                                                                                   |
| --- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | `lib/listings/jsonLd.ts`                                                    | schema.org types for the three healthcare subcategories that had none: Specialty Medicine → `Physician`; Mental & Behavioral Health and Telehealth Services → `MedicalBusiness`.                         |
| C2  | `lib/search/categoryKeywords.ts`                                            | "internal medicine" and "internist" point at Primary Care (they landed on Specialty Medicine by name); "ob gyn" (what "ob-gyn" normalizes to) and "obstetrician" point at Specialty Medicine.            |
| D1  | `scripts/data/listings-*.json` (13 files)                                   | 55 new rows: 31 published, 24 draft. Every row has `_verified` with sources and the NPI number.                                                                                                          |
| D2  | `scripts/data/listings-atlanta.json`, `-chicago.json`, `-houston.json`      | The 11 rows on the parent Healthcare category moved: 5 dentists → Dentists, 4 chiropractors → Chiropractic & Physical Therapy, 1 pharmacy → Pharmacies, 1 counseling practice → Mental Health & Therapy. |
| D3  | `docs/blacqlist/data/sourcing/medical-2026-11-29.md`, `medical-2026-11-29/` | Sourcing doc: evidence bar, counts, every row with sources, rows to double-check, drafts a person could promote; the research brief and 8 research logs with every dropped practice.                     |

**Category rule:** counseling practices (LPC, LCSW, LMFT) go to Mental Health & Therapy (Wellness), where search already sends "therapist" and "counseling"; psychiatrists and psychologists go to Mental & Behavioral Health. A virtual-only practice keeps its clinician category with `location_type` virtual, so Telehealth Services has no rows yet.

**Tests:** `tests/healthcare-routing.test.ts` (22): medical queries land on the right subcategory first (dentist, orthodontist, family doctor, internal medicine, ob-gyn, gynecologist, dermatologist, pediatrician, eye doctor, pharmacy, psychiatrist, psychologist, therapist, counseling, urgent care, telehealth and more), and every healthcare subcategory has a medical schema.org type. `tests/jsonld.test.ts`: the three new mappings.

## Checks (2026-11-29)

- Row checker over all 55 rows: key order, category, city and state (neighbour states per `cities.ts`), address rules, CTA, `price_range` null, hours as day numbers, phone and slug format, tagline and description length, no hype words, `_verified` complete, NPI in every published note, no duplicates against the corpus or between passes. Every NPI re-queried live: all active, state matches (4 known exceptions explained in the notes: stale NPI addresses and Illinois NPIs on a draft).
- `geocode-dry-run.ts --no-network`: 0 hard failures (Butler Pharmacy, Gulfport MS, dropped as outside the New Orleans metro). The 22 physical rows with no address are all older rows, same as 294.
- `tests/seed-corpus-values.test.ts` passes.

## Not Done Here

- Volume is under the target (55 vs about 130). Most Black clinicians found were employed, not owners, and many owners never state their race in a citable place. Memphis has no published row.
- 12 LA physicians from the BlackNLA directory and Watkins Family Dentistry (Memphis) are unchecked leads; see the sourcing doc.

## Rollout

1. Founder "merge" (GATE-DEPLOY).
2. Staging: `pnpm seed:launch --yes --categories=primary-care-physicians,specialty-medicine,pediatric-healthcare,dentists,vision-optometry,urgent-care,mental-behavioral-health,mental-health-therapy,pharmacies,telehealth-services`; set lat/lng; move the 11 existing rows with an `UPDATE` by slug (the seed is insert-only, so it will not move them); spot-check search ("black dentist houston", "pediatrician atlanta", "therapist chicago").
3. Prod (GATE-DATA): same seed, lat/lng and `UPDATE`. Embeddings fill on the daily cron.

**Seeded 2026-11-29:** staging published 932 → 963, prod 741 → 772 (+31 each). Both DBs: 55/55 rows (31 published, 24 draft), 55 details rows, 53 pins (the 2 virtual rows have no address), 177 hours rows, 0 rows in the wrong category, 0 seed errors.

The DB was already ahead of the corpus for the 11 moved rows: the 5 dentists and the pharmacy were already in Dentists and Pharmacies on both DBs, so only 5 rows changed by `UPDATE`:

- `chirojunky-atl`, `aligned-4-life-wellness-atl`, `change-of-pace-chiropractic-atl`, `atlanta-chiropractic-and-rehab-atl`: `specialty-medicine` → `chiropractic-physical-therapy`.
- `true-peace-counseling-wellness-atl`: `mental-behavioral-health` → `mental-health-therapy`.

**Undo:** delete the 55 new rows by slug (list in the sourcing doc); move the 4 chiropractors back to `specialty-medicine` and True Peace back to `mental-behavioral-health` by slug. The other 6 moved rows did not change in the DB.

## Second Pass on Drafts (2026-11-29)

The founder asked to "run a second pass on the medical drafts". All 24 drafts were researched again against the same bar (details and sources in the sourcing doc's "Second Pass on Drafts" section).

| Slug                                   | City      | Change                                                                  |
| -------------------------------------- | --------- | ----------------------------------------------------------------------- |
| `femelle-gynecology-and-wellness`      | Charlotte | draft → published                                                       |
| `premier-pharmacy-and-wellness-center` | Charlotte | draft → published                                                       |
| `whole-family-healing-group`           | Baltimore | draft → published                                                       |
| `smilespace`                           | New York  | draft → published                                                       |
| `dr-sharis-pediatrics`                 | Dallas    | draft → published; website, Zocdoc booking CTA, Instagram, founded 2021 |
| `pediatric-works`                      | Atlanta   | removed (FindABlackDoctor says "Black-Owned: No")                       |
| `growth-guidance-counseling`           | Atlanta   | Georgia phone and hours (stays draft)                                   |
| `art-of-aesthetics-dental-studio`      | Atlanta   | description drops a dentist no longer at the practice (stays draft)     |
| `gy-counseling`                        | Baltimore | founded 2006 (stays draft)                                              |
| `complete-care-dpc`                    | Houston   | founded 2023 (stays draft)                                              |

Every kept or promoted draft has a refreshed `_verified.note` ending with what is still missing.

**Applied 2026-11-29** (founder: "merge #434 and apply to staging and prod"). The seed is insert-only, so the change was `UPDATE`s by slug, staging then prod, each after a dry run. Writes were guarded on `status = 'draft'` and `deleted_at is null`, and each had to hit exactly 1 row. 12 writes per DB: the 5 promotes set to `published` with `published_at = now()`; 5 `listing_details_business` updates; Growth & Guidance's 7 hours rows (it had none); `pediatric-works` soft-deleted (`deleted_at = now()`). Staging published 963 → 968, prod 772 → 777. All 5 promotes have map pins; meaning-search embeddings fill on the 07:00 UTC cron.

**Undo:** set the 5 promotes back to `draft` with `published_at = null`; clear `deleted_at` on `pediatric-works`. The field fixes are corrections and need no undo.
