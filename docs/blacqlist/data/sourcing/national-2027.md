# National Seeding: Source Log

Started December 31, 2026. Tickets [506](../../tickets/506-national-seeding-ready.md) [507](../../tickets/507-seeding-tools.md), [509](../../tickets/509-institutions-batch.md), [510](../../tickets/510-b2b-batch.md) and [512](../../tickets/512-b2b-batch-2.md).

## Batches

| Batch | Source | Live | Hand-check | Staging | Production |
|---|---|---|---|---|---|
| `nyc-1` (pilot) | New York City certified list | 100 | 25 of 25 right | December 31, 2026. A second run added nothing; undo tested | Waits for founder |
| `shoppers-2` | New York City, Delaware, Cincinnati and Norfolk lists | 175 | 25 of 25 right | December 31, 2026. A second run added nothing | Waits for founder |
| `pros-3` | New York City, Delaware and Norfolk lists (160), web research (48) | 208 | 49 of 50 right, in two draws; one description fixed | December 31, 2026. A second run added nothing | Waits for founder |
| `places-4` | Web research | 209 | 25 of 25 right; all 209 sites also scanned for signs of closing or moving | December 31, 2026. A second run added nothing | Waits for founder |
| `institutions-5` | Federal college and credit union lists, web research | 247 | 25 of 25 right, with one tagline made more exact; every site also scanned for signs of closing or moving | December 31, 2026. A second run added nothing | Waits for founder (508 went live January 1, 2027) |
| `b2b-6` | New York City, Delaware, Cincinnati and Norfolk lists | 250 | 24 of 25 right; one description fixed, then every number and award or license claim in the batch checked against its source. All 250 sites also scanned for signs of closing or moving | January 1, 2027. A second run added nothing | Waits for founder |
| `b2b-7` | New York City, Delaware and Cincinnati lists | 250 | 25 of 25 right. Claims about years, numbers, licenses and ownership checked against each site; four descriptions fixed. All 250 sites also scanned for signs of closing or moving | January 1, 2027. A second run added nothing | Waits for founder, and for 511 to be live |

`shoppers-2` by state: New York 113 (89 in New York City), Delaware 22, Ohio 20, Virginia 11, New Jersey 4, Connecticut 2, and one each in Maryland, Michigan and North Carolina.

`pros-3` by state: New York 140 (106 in New York City), Delaware 9, Virginia 8, Georgia 7, New Jersey 6, Florida and Texas 5 each, California 4, Indiana and Minnesota 3 each, two each in Maryland, DC, Ohio and North Carolina, and one each in ten more states. Mostly lawyers, therapists, home care, artists, galleries and film.

`places-4` by state: Texas 32, Georgia 20, Illinois 19, California 18, North Carolina 16, New York 15, Maryland 14, Pennsylvania 13, Michigan 10, DC 7, Virginia 5, and 40 across 22 more states. 103 are in our 13 cities. By kind: bookstores 38, wine and spirits 19, hotels and inns 17, interior design 13, yoga and Pilates 11, banks 9, and 102 more.

`institutions-5` by kind: 89 colleges and universities, 58 museums and galleries, 31 nonprofits, 23 credit unions, 20 theaters, 18 cultural organizations and 8 dance companies. They are in 34 states, DC and the U.S. Virgin Islands; 65 are in our 13 cities. All carry the Black Institution label.

`b2b-6` by state: New York 141 (110 in New York City), Ohio 31, Delaware 21, Virginia 16, New Jersey 11, Pennsylvania 8, Maryland and DC 6 each, Georgia and Illinois 2 each, and one each in six more states. Mostly builders, trades, consulting, IT, real estate, cleaning, staffing, accounting and security.

`b2b-7` by state: New York 208 (161 in New York City), New Jersey 17, Connecticut 5, California and Maryland 3 each, Illinois and Pennsylvania 2 each, and one each in nine more states and DC. Mostly architects and engineers, suppliers, security, builders, consulting, IT, media, education and events.

## Right Before Each Batch Goes to Production

- Check certification dates again and leave out any that ended and weren't renewed. Ending soon:
  - `nyc-1`: Wukkout and De L'or Cakery (February 28, 2027), Embroidery Place (March 31)
  - `shoppers-2`: Gibbons Family Fitness and Jody D Health Coach (December 31, 2026), MeSee Cupcakes (January 26, 2027), Maliek Dance Theater (February 28), African Holistic Health Chapter of NY and Rosemerry Sparkle (March 31)
  - `pros-3`: HERShot! Productions (January 31, 2027), Transcendent Enterprise (February 28), Bryant Rabbino and Marous Law Group (March 31)
  - `b2b-6`: Creative Form Development, Jacobsen/Daniels, NOM Media and OGC Electrical Contractor (April 30, 2027), Spartan Demolition and Upgrade Security Solutions (May 31)
  - `b2b-7`: Clynice Travel & Tourism Consulting, Greene Developers, IT Custom Solution and Signed By McFly (May 31, 2027); APTASK Global Workforce, Envisioned Events by Suzette, Focused Solutions Services, Sunny Day Marketing and W. Allen Engineering (June 30); Dreamland Security Services and Universal Equations (July 31)
- Check that 5 Points Art Gallery + Studios is still open. News reported a foreclosure case in late 2025 and new loan terms in March 2026.
- `places-4` holds no certifications. Check that these are still open and at the same address: Third Eye Books (running a fundraiser), Prescription Shoppe (may move), Blk Girls Green House (thin recent proof), Literature & Libations (holiday trailer), Cleav's Family Market (shows two addresses).
- `institutions-5`: check that Paine College is still teaching, that the African American Art & Culture Complex is still at its temporary address, and that the American Jazz Museum's hours haven't changed.

## Used

**New York City certified business list** (`data.cityofnewyork.us`, dataset `ci93-uc8s`, read December 31, 2026)

- Terms: city law makes public data sets available without license or restrictions on use, though the city may ask that the source and version be named (Administrative Code § 23-502).
- 3,850 businesses recorded as Black-owned. None expired; 5 repeats.
- 378 are shopper-facing, in New York City, and list a website. We visited those.
- 194 passed every check. The rest had a site that was down, blocked, too thin, or didn't show a matching name, town or phone. Two were already on The BLACQList.
- The pilot is 100 of the 194. Medical and legal ones wait for batch 3, business services for batch 5, the rest for batch 2.
- Food places were also checked against news and, where they have a record, city restaurant inspections.

**Delaware certified businesses** (`data.delaware.gov`, dataset `8dxf-6ahp`, read December 31, 2026)

- Terms: public domain. The list holds current certifications only and is refreshed daily.

**Cincinnati certified businesses** (`2iq3-bugw`, read December 31, 2026)

- Terms: public domain. We keep only rows marked active.

**Norfolk certified businesses** (`393b-ph9i`, read December 31, 2026)

- Terms: the city's open data ordinance (No. 46,912, 2017). Last updated October 9, 2024.
- 148 certifications had not expired when we read it.

**Web research** (`pros-3`, December 31, 2026)

- For businesses no government list names: 18 law firms, 18 artists and galleries, 7 medical practices and 5 dental practices.
- Each needs words saying the business or its owner is Black, words tying that person to the business, and dated activity in 2025 or later. `web.ts` opens the pages again and looks for those exact words.
- Who said Black-owned: a news article for 25, the owner in an interview, press release or sponsored post for 17, the business's own site for 6. The review sheet says which.
- Medical and dental owners must be active in the federal clinician registry (`npiregistry.cms.hhs.gov`).

**Web research** (`places-4`, December 31, 2026)

- Same proof rules. Our 13 cities' thin categories, plus banks, bookstores, farms and inns nationwide.
- Who said Black-owned: a news article for 97, the business's own site for 80, the owner in an interview, press release or sponsored post for 32. The review sheet says which.
- Four sites show their words only in a browser, so we opened them by hand: Leak & Sons, Austen's Shelf, Black Garnet Books and Liz's Book Bar. Each Page shows just the town.
- Therapists were checked for discipline by web search only, which is not an official clearance.

**Institutions** (`institutions-5`, December 31, 2026)

- **Colleges (89):** on the federal list of historically Black colleges (Integrated Postsecondary Education Data System, 2024), with dated 2026 or 2027 activity on the college's own site.
- **Credit unions (23):** on the National Credit Union Administration's list of minority institutions as serving Black Americans (September 30, 2026).
- **Nonprofits (125):** in the IRS nonprofit records (read through ProPublica's Nonprofit Explorer API), and their own site says in words that they are Black-led or devoted to Black communities, history or culture.
- **Publicly run (10):** museums and centers run by a city, state or university whose own site says the same.
- 17 sites don't show the name, town or phone the way our checker reads it. A person read each one, and the seed file says what matched.
- Founding years appear only where the site shows them. Instagram links were dropped where the site linked to a parent body or sports team.

**Extra checks**

- Lawyers: official records in New York (`eqw2-r5nb`, current registration only), California and Pennsylvania. In other states we could only search the web, which is not an official clearance. Two firms were left out after this check.
- New York health businesses: no owner we could name matched the state's physician discipline list (`ebmi-8ctw`). It doesn't cover therapists, dentists or nurses.

- New York food places: the city's restaurant inspection list (`43nn-pn8j`) shows only active ones. A working website alone doesn't prove a place is open: Seasoned Vegan Real Quick still has a site but closed in May 2025, so it was left out.
- "Online Only" goes on a Page only when the business sells by mail or online. Coaches, print shops, workshops and foods sold in stores show just their town.

## Held Back from `shoppers-2`

- 8 whose website never shows the name on the government record.
- 3 franchises (All Dry of Norfolk, Oxi Fresh Chesapeake, Minuteman Press Norfolk), until the founder decides on franchises.
- Business services wait for batch 5, and care and medical for batch 3.

## Held Back from `places-4`

- **New colleges, museums, credit unions and nonprofits:** now in `institutions-5`.
- **Proof unclear or location unclear:** Mosby Tax, Bliss Books & Wine, Deadstock Coffee, Brown Girl Farms, Jungalow, Banister Ford, Boheme Retreats, The Black Home.
- **Confirm it's open first:** Black Kahawa, Harlem Doggie Day Spa, MaryMac's.
- **Website problem:** ESRA Realty, Clyopatra Winery.
- **Website blocks our checker:** Philly Cuts, OffBeat, A Small Place, Coleman Crest.
- **State license not checked yet:** Infinite Growth, Back2Life, Regenerative Therapy.
- **Shares a website with a listed inn:** Mansion at Noble Lane, Akwaaba Philadelphia.
- **Ask first:** Corey Damen Jenkins.
- **Leads to check:** All Things Inspiration (Georgia), The Book Cellar (Conyers, Georgia).

## Held Back from `institutions-5`

- **Closed for now, revisit when open:** Greenwood Cultural Center (early 2027), Mary & Eliza Freeman Center (February 2027), Buffalo Soldiers National Museum, South Side Community Art Center, SHAPE Community Center, Pullman Porter Museum (2027).
- **Not open yet:** African American Museum of the Performing Arts.
- **No fall 2026 classes:** Saint Augustine's University.
- **Website asks automated visitors to stay out, or blocks our checker:** Meharry Medical College, Delaware State, Edward Waters, Interdenominational Theological Center, Morris Brown, Coppin State, Elizabeth City State. A person can check these by hand.
- **Website wouldn't load or had no readable text:** Rust, Bennett, Livingstone, Wilberforce, Stillman.
- **Location, name or website unclear:** National Black Doll Museum, Arise Community Credit Union, United Neighborhood Federal Credit Union, National Black Farmers Association.
- **Confirm it's open first:** M Ensemble.
- **Already on The BLACQList:** Hope Credit Union.
- **No website found:** several small credit unions, among them Hill District, Greater Kinston, Edisto, Richmond Heritage, Pee Dee and Halifax.

## Held Back from `b2b-6`

- **No fitting category at the time:** 22 architects and engineers, and 9 suppliers and wholesalers. Ticket 511 adds the categories; the ones that passed are in `b2b-7`.
- **Franchises, until the founder decides:** Wow 1 Day Painting, Temporary Wall Systems, Pillar To Post and Snapology, along with the 3 held from `shoppers-2`.
- **Sells to shoppers, moved to `b2b-7` where they passed:** Crafty Cloth, Hairline Illusions, Fountain Pimento Oil, Sock Bag, Signed By McFly, Ariventures.
- **Website is temporary, too thin, or doesn't show the name on the record:** about 20.
- **No website listed:** 10 in Delaware and Norfolk. A person can look these up.

## Held Back from `b2b-7`

- **Not read yet:** about 50 more New York City records with working websites, for the next batch.
- **Website is temporary, too thin, or doesn't match the record:** about 30.
- **No fitting category:** a drug-testing storefront in Harlem.

**Still thin in our cities:** home services in New Orleans, Memphis and Baltimore; beauty in Los Angeles, New Orleans, Memphis and Atlanta; auto in Los Angeles, Dallas, Baltimore and Memphis; money in Detroit, Philadelphia, Baltimore, Memphis, Charlotte and DC. Painters, landscapers, cleaners, tutors, music schools and midwives are thin everywhere.

## Leads Only or Not Connected Yet

| Source | Rows | Before use |
|---|---|---|
| Baton Rouge vendors (`6w2f-pxr9`) | 1,361 | Leads only. A vendor list, with no websites |
| Austin certified (`94ap-hnnv`) | 778 | Leads only. Doesn't show whether a certification is current; no town or website |
| blackdoctors.com | about 938 profiles | Leads only. Confirm license and who owns the practice elsewhere |
| Boston certified | 973 | Leads only. Doesn't say which businesses are Black-owned |

To look into: Philadelphia, Washington State.

## Not Used

| Site | Why |
|---|---|
| We Are Black America | Terms bar copying; founder said skip |
| National Dental Association | Bars automated collection; founder said skip |
| BlackDoctor (.org, .com) | Blocks automated reading |
| blacklawyers.com | Blocks access |
| blacklawyers.org, blackdentists.com | For sale |
| blacklawyers.net, blackartists.com | Placeholder pages |
| blackdentists.org, blackartists.org | No site |
| blackdoctors.org | No directory |
| Texas HUB | Blocks access |
| Baltimore, Detroit, DC, NYSDOT, NC DOT, Los Angeles, Connecticut, Rocky Mount, Little Rock, Charleston, Tallahassee | The list doesn't say which businesses are Black-owned |
| Los Angeles "Black-Owned Businesses" (`vygi-vxyg`) | Copied from Yelp in 2020 |
| New Jersey (`tfhb-8beb`), Maryland (`djj3-7sjc`) | No Black-owned field; only a link |
| FDIC minority bank list | Blocks automated reading |
