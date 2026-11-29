# Ticket 295: SOUTH Group, Pass 2 Log (Houston, Dallas, New Orleans)

Researched 2026-11-29. Web-only and read-only: no practice was contacted and no form was submitted. This file lists only rows that are new in pass 2. None of the 7 pass-1 rows or 18 pass-1 drops was re-added.

- Every row was checked against existing-listings.txt and the other out/ row files by name, slug and domain. There were no matches.
- All NPIs were looked up live in NPPES on 2026-11-29.
- `bin/check.py --npi` passed with 0 errors and 0 warnings.

Counseling-only practices (LPC/LCSW/LMFT) use `mental-health-therapy`. Psychologists and psychiatrists use `mental-behavioral-health`.

## Houston (houston-tx)

| Name                                      | Category                 | Status | Evidence Summary                                                                                                                                                                                                                                                                                                                                                                                             | Sources                                      |
| ----------------------------------------- | ------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| Moore Mental Health & Behavioral Services | mental-behavioral-health | draft  | Black evidence is only ShoppeBlack's undated "Black-owned mental health practices" list, which names the practice but not the clinician. The own site names Dr. Melissa A. Moore, PsyD as founder. NPI 1609131127 is active and its LOC matches the site; it was updated 2026-11-02. Org NPI 1639428980 (AO Owner). Activity is weak: the NPI update is the only 2025-26 sign, and the blog dates from 2018. | shoppeblack.us; moorementalhealth.com; NPPES |

Houston has no published rows in pass 2. I swept OB-GYN, optometry, pharmacy and mental health and found nothing that met the published bar (see Dropped).

## Dallas (dallas-tx, includes Fort Worth and suburbs)

| Name                               | Category                | Status                 | Evidence Summary                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Sources                                                                       |
| ---------------------------------- | ----------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Indigo Dentistry (Cedar Hill)      | dentists                | published              | The own site says "Black-owned, Woman-owned". VoyageDallas 2020-08-03 has Dr. Kera Collier saying she opened her own office in Feb 2020. Texas Metro News 2025-02-20 Black-owned DFW list. NPI 1912138751 is active and its LOC matches. Own site dateModified 2026-09-11, (c) 2026.                                                                                                                                                                                                   | indigodds.com; voyagedallas.com/?p=247518; texasmetronews.com/?p=88061; NPPES |
| Love Your Smile Dentistry (Irving) | dentists                | published              | VoyageDallas 2020-07-20, Dr. Kristen Ellis: "we are a Black-owned, woman-led business" and "As the owner". The own site says she is the owner. NPI 1811283450 and org 1063163293 (AO Owner & Dentist), both active. Own site dateModified 2026-07-17; Square booking page live.                                                                                                                                                                                                        | voyagedallas.com/?p=246331; loveyoursmiledfw.com; NPPES                       |
| Allen Smile Design (Allen)         | dentists                | published (least sure) | Texas Metro News 2024-11-07, "Black Business: Allen Smile Design, owner Dr. Tonie Lewis". The Black evidence is the series label and headline only; the body does not restate race. NPI 1649368077 is active and its LOC matches. Birdeye Google reviews from 5 days and 1 week before 2026-11-29.                                                                                                                                                                                     | texasmetronews.com/82220; reviews.birdeye.com; allensmiledesign.com; NPPES    |
| ThinkWell+ Counseling (Dallas)     | mental-health-therapy   | draft                  | Black evidence is only ShoppeBlack's undated list. The own site names Dr. Jada Jackson-Hill, Ed.D., LPC-S as founder, with no Black statement. NPI 1184158149 is active, but its LOC (Lancaster, not updated since 2017) does not match the site. Own site (c) 2025-2026.                                                                                                                                                                                                              | shoppeblack.us; thinkwellplus.com; NPPES                                      |
| ExtraCare Concerns (Fort Worth)    | primary-care-physicians | draft                  | Black Enterprise 2022-09-07: "a Black-owned healthcare facility in Fort Worth", physician "founder and CEO". There is a name conflict: the article says "Dr. Patricia Horace" and "Dr. Harris", while NPPES has Patricia Harris / Patricia Lois Roberts, DO. Org 1831645217, PLLC 1366940470 and individual 1053382846 are all active. Activity is weak: only NPI updates dated 2026-05-01. Both own domains are dead, so the clinic may be closed. Address and phone come from NPPES. | blackenterprise.com; NPPES                                                    |

## New Orleans (new-orleans-la)

| Name                       | Category              | Status    | Evidence Summary                                                                                                                                                                                                                                                                                                                                              | Sources                                  |
| -------------------------- | --------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Elite Therapy (Harvey, LA) | mental-health-therapy | published | Own site About page: "Arianne L. Washington, LPC-S is the proud owner…", "As a Black woman…", "Founded in 2018". Also on ShoppeBlack's list. NPI 1376082214 and org 1376180059 (AO Owner, updated 2025-10-10), both active. Blog post dated 2025-05-28 and a post referencing 2026. The address comes from the NPPES org LOC because the own site shows none. | elitetherapy.love; shoppeblack.us; NPPES |

New Orleans has 1 row. I swept primary care, OB-GYN, pediatrics and pharmacy and found no qualifying candidate.

## Dropped

| Name                                                 | Reason                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Carlos & Parnell OBGYN (Dallas), pass-1 lead         | The own site (carlosparnellobgyn.com) is copyrighted "C-HCA, Inc.", which suggests HCA (a hospital system) runs or owns it. It names no physicians and has no dated activity; the only review found is from Oct 2024.                                                                                                    |
| Dorrough Medical Services PLLC (Dallas), pass-1 lead | No Black-ownership evidence. MapQuest shows it Closed, and NPI 1295499184 has not been updated since 2022.                                                                                                                                                                                                               |
| Craig Thomas, OD (DFW), pass-1 lead                  | No Texas optometrist NPI under that name.                                                                                                                                                                                                                                                                                |
| Malcolm X Pediatric Clinic (Dallas), pass-1 lead     | No Black-ownership evidence and the owner is not named. NPIs 1982904165 and 1518290469 have not changed since 2010.                                                                                                                                                                                                      |
| Woodus Obstetrics & Gynecology (Cedar Hill)          | TMN 2024-05-17 says Dr. Tiffany Woodus "established" it, with Black evidence only from the headline. Her NPI 1679776942 moved on 2026-01-12 to 2302 Lone Star Rd, Mansfield, an apparent hospital-group OB/GYN location. Org NPI 1629600309 has not been updated since 2024, so current independence can't be confirmed. |
| De Shawndranique Gray, MD (Mansfield OB-GYN)         | No Black-ownership source.                                                                                                                                                                                                                                                                                               |
| The Brace Place (Grand Prairie orthodontics)         | VoyageDallas 2017 shows ownership but has no Black statement.                                                                                                                                                                                                                                                            |
| Serenity Women's Health & Medspa (Pearland)          | VoyageHouston 2020-11-10 says "black-owned and operated". But the own domain does not resolve, I found no 2025-26 activity, and it is part medspa.                                                                                                                                                                       |
| Honeycomb Clinic (Houston, Dr. Tisha Rowe)           | A directory says "minority- and women-owned" only, and I found no source tying a Black statement to the owner. The practice appears under Privia (myprivia.com, Privia provider directory), a large medical group.                                                                                                       |
| Eden Dental Aesthetics (Dr. Brandon Mack)            | No explicit Black statement. Location is unclear (one directory shows Tampa).                                                                                                                                                                                                                                            |
| Smile Snob (Dr. Mia Burney)                          | Ownership is shown, but there is no Black statement.                                                                                                                                                                                                                                                                     |
| Kimberly Cares, LLC (Houston NP)                     | The only source is an article about 6 years old. No address or recent activity was verified. Not pursued.                                                                                                                                                                                                                |
| Kweli Counseling (New Orleans)                       | Black ownership not verified within budget. Not pursued.                                                                                                                                                                                                                                                                 |
| Dr. Jill Waggoner (DFW family practice)              | Named in the TMN 2025-02-20 list, but no practice name was found. Not pursued.                                                                                                                                                                                                                                           |
| 10 Day Smiles of Arlington                           | "Black-owned" appears only in an issuu search snippet and could not be verified. Not pursued.                                                                                                                                                                                                                            |
| Psychology Today Houston/Pearland therapists         | Directory ethnicity field only. Not pursued.                                                                                                                                                                                                                                                                             |

**Sweeps with no qualifying result:**

- Dallas pharmacy and Dallas primary care.
- New Orleans primary care, pediatrics, pharmacy and OB-GYN.
- Houston optometry and Houston pharmacy. We Care Rx was already a pass-1 drop.
- Black Enterprise's 2025-08-25 list of Black-owned pharmacies has no TX or LA entries.

## Counts (City x Category x Status)

| City           | Category                 | Published | Draft |
| -------------- | ------------------------ | --------- | ----- |
| dallas-tx      | dentists                 | 3         | 0     |
| dallas-tx      | mental-health-therapy    | 0         | 1     |
| dallas-tx      | primary-care-physicians  | 0         | 1     |
| houston-tx     | mental-behavioral-health | 0         | 1     |
| new-orleans-la | mental-health-therapy    | 1         | 0     |
| **Total**      |                          | **4**     | **3** |

| City        | Published | Draft |
| ----------- | --------- | ----- |
| Houston     | 0         | 1     |
| Dallas      | 3         | 2     |
| New Orleans | 1         | 0     |

Dropped this pass: 16.

## Searches

I used 32 of the 45 WebSearch calls budgeted, plus page fetches and curl downloads of the candidates' own sites. NPPES API lookups are not counted.
