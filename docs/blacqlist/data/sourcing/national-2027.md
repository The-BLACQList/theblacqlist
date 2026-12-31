# National Seeding: Source Log

Started December 31, 2026. Tickets [506](../../tickets/506-national-seeding-ready.md) and [507](../../tickets/507-seeding-tools.md).

## Batches

| Batch | Source | Live | Hand-check | Staging | Production |
|---|---|---|---|---|---|
| `nyc-1` (pilot) | New York City certified list | 100 | 25 of 25 right | December 31, 2026. A second run added nothing; undo tested | Waits for founder |
| `shoppers-2` | New York City, Delaware, Cincinnati and Norfolk lists | 175 | 25 of 25 right | December 31, 2026. A second run added nothing | Waits for founder |

`shoppers-2` by state: New York 113 (89 in New York City), Delaware 22, Ohio 20, Virginia 11, New Jersey 4, Connecticut 2, and one each in Maryland, Michigan and North Carolina.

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

**Extra checks**

- New York food places: the city's restaurant inspection list (`43nn-pn8j`) shows only active ones. A working website alone doesn't prove a place is open: Seasoned Vegan Real Quick still has a site but closed in May 2025, so it was left out.
- "Online Only" goes on a Page only when the business sells by mail or online. Coaches, print shops, workshops and foods sold in stores show just their town.

## Held Back from `shoppers-2`

- 8 whose website never shows the name on the government record.
- 3 franchises (All Dry of Norfolk, Oxi Fresh Chesapeake, Minuteman Press Norfolk), until the founder decides on franchises.
- Business services wait for batch 5, and care and medical for batch 3.

## Leads Only or Not Connected Yet

| Source | Rows | Before use |
|---|---|---|
| Baton Rouge vendors (`6w2f-pxr9`) | 1,361 | Leads only. A vendor list, with no websites |
| Austin certified (`94ap-hnnv`) | 778 | Leads only. Doesn't show whether a certification is current; no town or website |
| blackdoctors.com | about 938 profiles | Leads only. Confirm license and who owns the practice elsewhere |

To look into: Philadelphia, Boston, Washington State.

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
