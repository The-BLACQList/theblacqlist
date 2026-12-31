# National Seeding: Source Log

Started December 31, 2026. Tickets [506](../../tickets/506-national-seeding-ready.md) and [507](../../tickets/507-seeding-tools.md).

## Batches

| Batch | Source | Live | Hand-check | Staging | Production |
|---|---|---|---|---|---|
| `nyc-1` (pilot) | New York City certified list | 100 | 25 of 25 right | December 31, 2026. A second run added nothing; undo tested | Waits for founder |

## Used

**New York City certified business list** (`data.cityofnewyork.us`, dataset `ci93-uc8s`, read December 31, 2026)

- Terms: city law makes public data sets available without license or restrictions on use, though the city may ask that the source and version be named (Administrative Code § 23-502).
- 3,850 businesses recorded as Black-owned. None expired; 5 repeats.
- 378 are shopper-facing, in New York City, and list a website. We visited those.
- 194 passed every check. The rest had a site that was down, blocked, too thin, or didn't show a matching name, town or phone. Two were already on The BLACQList.
- The pilot is 100 of the 194. Medical and legal ones wait for batch 3, business services for batch 5, the rest for batch 2.
- Food places were also checked against news and, where they have a record, city restaurant inspections.

## Not Connected Yet

| Source | Rows | Before use |
|---|---|---|
| Baton Rouge vendors (`6w2f-pxr9`) | 1,361 | Public domain. Find out how ethnicity is recorded; no websites |
| Austin certified (`94ap-hnnv`) | 778 | Read the terms; no websites |
| Cincinnati certified (`2iq3-bugw`) | 281 | Public domain; connect it |
| Norfolk certified (`393b-ph9i`) | 243 | Read the terms; many may be expired |
| blackdoctors.com | about 938 profiles | Leads only. Confirm license and who owns the practice elsewhere |

To look into: Philadelphia, Baltimore, Boston, DC, Delaware, Washington State.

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
