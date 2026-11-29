# Ticket 295: Medical, EAST Pass 2 (2026-11-29)

Cities: washington-dc (DC/MD/VA), baltimore-md, philadelphia-pa, new-york-ny.
Deduped against existing-listings.txt and every out/\*-rows.json, including pass-1 east-rows.json and pass-1 drops.
Rows: `east2-rows.json` (2 new rows).

## washington-dc

| Name                | City        | Category | Status           | Black evidence                                                                                                                                                             | NPI                                          | Activity                                                   |
| ------------------- | ----------- | -------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------- |
| Waldorf Dental Care | Waldorf, MD | dentists | published (high) | Own site: "Dr Shumate is an African American Dentist in Waldorf MD and has operated this dental practice since 2013"; homepage: "one of a few black dentist in Waldorf MD" | 1417236613, active, Dentist General Practice | Squarespace /dental-team data updated 2026-05-08; (c) 2026 |

## baltimore-md

| Name               | City                                     | Category            | Status         | Black evidence                                                                                                                                  | NPI                                                    | Activity                                                                                |
| ------------------ | ---------------------------------------- | ------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| GY Counseling, LLC | Millersville, MD (virtual, statewide MD) | telehealth-services | draft (medium) | Psychology Today self-description only: "owned by a Black woman Psychologist" (owner unnamed; the org NPI license matches Genevieve Gaisie PhD) | Org 1770702367, active, Psychologist; indiv 1982671509 | Site (c) 2026, sitemap lastmod 2026-11-19 (platform); PT accepting tele-therapy clients |

Note: GY is virtual-only per its own site, so it goes in `telehealth-services` (brief table). If a merger prefers the clinician type, use `mental-behavioral-health` (psychologist-owned).

## philadelphia-pa

No new rows. Pharmacy and pediatrics/OB-GYN sweeps found no new qualifying practice (see Dropped).

## new-york-ny

No new rows. Pharmacy and pediatrics/OB-GYN sweeps found no new qualifying practice (see Dropped).

## Dropped

| Name                                                                                                                      | City               | Reason                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Abundant Life and Wellness Counseling Services (Kamica Speaks, LCPC-S)                                                    | Hanover/Severn, MD | No Black-ownership evidence ("Black" appears only under PT client focus); PT shows MD license LC8576 as Expired; NPI location looks residential              |
| Green Valley Pharmacy                                                                                                     | Arlington, VA      | Closed (~2017, after Leonard "Doc" Muse died); ARLnow 2021-09-29 says the building is becoming a restaurant                                                  |
| Sōlace Pharmacy (Marcus Patterson)                                                                                        | Philadelphia, PA   | No Black evidence (Philly Mag 2026-08-06); MapQuest shows it closed                                                                                          |
| Keystone Pharmacy (Dwayne Weaver)                                                                                         | Philadelphia, PA   | Owner's race not stated                                                                                                                                      |
| Harlem Gardens Pharmacy (Michelle Andoll)                                                                                 | New York, NY       | Owner's race not stated                                                                                                                                      |
| Sugar Hill Pharmacy                                                                                                       | New York, NY       | No ownership information                                                                                                                                     |
| Howard E. Young's Pharmacy                                                                                                | Washington, DC     | Historical, not operating                                                                                                                                    |
| Grubb's Southeast Pharmacy                                                                                                | Washington, DC     | Already a pass-1 drop; sources show Korean American / other co-owners, "BIPOC-owned" only                                                                    |
| DC pharmacy run by "two African-born classmates" (Roanoke Tribune)                                                        | Washington, DC     | Article unreachable (SSO redirect); "African-born" wording isn't "Black" ownership; no name confirmed                                                        |
| Seat Pleasant Drugs                                                                                                       | DC/MD line         | Ownership unknown                                                                                                                                            |
| Dr. Nekia Staley-Neither, DDS                                                                                             | Landover, MD       | No Black evidence                                                                                                                                            |
| Jackson-George Dental, Shelton Family Dental, Advanced Dental Care of Baltimore, Perkins Dental Care, Kelvin B. Smith DDS | Baltimore, MD      | Only source is a promotional blog list (supportblackowned.com), not news or a self-listing; wrong or outdated addresses for 3 of 5; no own site says Black   |
| TRiiBE Medical (Dr. Uloma Ibe)                                                                                            | Upper Marlboro, MD | The only "Black" mention is a patient review                                                                                                                 |
| Capitol Radiology (Dr. Doriann Thomas)                                                                                    | Laurel, MD         | Black-owned (Washington Informer 2024-10-02), but FDA revoked its MQSA certificate 2022-06-30 (regulatory action); Chapter 11 July 2025; site stale (c) 2010 |
| Smiles of Loudoun Dentistry (Dr. Steve Yopa)                                                                              | Leesburg, VA       | Chamber "Black Business Month" spotlight (2022) never states he is Black; NPI location is Reston, not Leesburg                                               |
| Thomasena Ellison, MD (OB-GYN)                                                                                            | Brooklyn, NY       | FindABlackDoctor "Black-Owned: Yes", but website is Maimonides (hospital-employed)                                                                           |
| Big Apple Urgent Care (Dr. Tamara Moise)                                                                                  | Brooklyn, NY       | Domain now redirects to verificator.cc (hijacked/spam); no org NPI found                                                                                     |
| Dr. Yonette Davis                                                                                                         | Bronx, NY          | Employed by Oak Street Health                                                                                                                                |
| William F. King Jr. MD; Enitan Adegite MD; Pierre Chanoine MD (pediatrics)                                                | Philadelphia, PA   | Employed (Temple / community health centers, Tower Health, St. Christopher's)                                                                                |
| Dr. Ala Stanford Center for Health Equity                                                                                 | Philadelphia, PA   | Nonprofit health-equity center                                                                                                                               |
| Black Doctors Consortium clinic; Twin Sister Docs                                                                         | Philadelphia, PA   | Already pass-1 drops                                                                                                                                         |
| Intentional Healing Space (Cortina Darden)                                                                                | MD                 | "Black" appears only under PT client focus; not accepting clients                                                                                            |
| Divine Counseling                                                                                                         | MD                 | "BIPOC" only                                                                                                                                                 |
| Moksha Living / Legacy Therapy, Village Builders, Onyx, Embracing Wellness                                                | Washington, DC     | "Black/POC" or unverified ownership; not verified within the search budget                                                                                   |
| Calvert County Black Business Month page; MD Commerce spotlights (2020, 2021)                                             | MD                 | No medical practices listed                                                                                                                                  |
| "Dr. Kerr" (NY OB, FindABlackDoctor)                                                                                      | New York, NY       | Not followed up within budget                                                                                                                                |

## Counts

| City            | Published    | Draft                   |
| --------------- | ------------ | ----------------------- |
| washington-dc   | 1 (dentists) | 0                       |
| baltimore-md    | 0            | 1 (telehealth-services) |
| philadelphia-pa | 0            | 0                       |
| new-york-ny     | 0            | 0                       |
| **Total**       | **1**        | **1**                   |

Dropped: 26 table rows (some rows group several names); see the Dropped table.

## Searches

- WebSearch: 42 of 45. The last 3 (BK Reader Brooklyn, Inquirer Philadelphia, DC Ward 7/8 pharmacy) gave nothing new.
- Also used: page fetches/greps (own sites, Psychology Today, Squarespace JSON, sitemaps) and NPPES API lookups via bin/npi.py (not counted as searches).
- Pharmacy sweep result: no currently operating Black-owned independent pharmacy met the bar in any of the four cities.
