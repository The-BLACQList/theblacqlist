# 512: Second Business-to-Business Batch

**Founder, January 1, 2027:** "add the new categories and start on the next batch."

## Why
Batch 6 left out architects, engineers, suppliers and wholesalers because we had no category for them. [511](511-two-business-categories.md) adds both categories, so they can go in now.

## Change
Data files only, on top of 510 and 511.

- **Batch 7** (`scripts/data/national/b2b-7.json`): 250 businesses in 16 states and DC, the most we allow in one batch. They come from the New York City, Delaware and Cincinnati certified lists. 34 are architects and engineers, and 21 are suppliers and wholesalers.
- **Words** (`scripts/seeding/copy/b2b-7.json`): our own short descriptions.

The seeding rules from [507](507-seeding-tools.md) still apply: a current certification, its own working website that matches the record, no owner names taken from the lists, no copied text or photos, and a street or phone only if its site shows it.

## Run
```
npx tsx scripts/seeding/pins.ts --batch=b2b-7
npx tsx scripts/seeding/build.ts --source=nyc-sbs,delaware,cincinnati,norfolk --batch=b2b-7
npx tsx scripts/seed-launch-listings.ts --yes --file=scripts/data/national/b2b-7.json --manifest=<list.jsonl>
```

## Checked
- 25 drawn at random and read against their sites: 25 right.
- Claims about years, numbers, licenses and veteran, woman or Black ownership were checked against each site. Four descriptions said more than the site does; fixed before staging.
- 20 Instagram links that belonged to a website theme or a person, or that we couldn't tie to the business, were taken out.
- No match by name, website or phone with production (as read December 31) or the earlier batches.
- All 250 sites scanned for signs of closing or moving: none found.
- Staging: 250 added, and a second run added nothing.
- 20 Pages opened at phone size: right name, words and town (online-only Pages show no town). Seven searches find them, and both new categories work as Discover filters.

## Release
Merging adds no Pages. Order on production: the 511 migration, then the 511 merge, then this batch once the founder OKs it. Without 511, 55 of these have no category to sit in.
Sources, counts and what was left out: [national-2027](../data/sourcing/national-2027.md).
