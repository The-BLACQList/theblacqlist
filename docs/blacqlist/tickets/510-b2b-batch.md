# 510: Business-to-Business Batch

**Founder, January 1, 2027:** "yes, approve the label and start the business-to-business batch."

## Why
Companies and public agencies look for Black-owned builders, consultants, staffing firms and IT support too. Government lists hold far more of these than of shops, and we left them out of the first batches on purpose.

## Change
Data files only.

- **Batch 6** (`scripts/data/national/b2b-6.json`): 250 businesses in 15 states and DC, the most we allow in one batch. All come from the New York City, Delaware, Cincinnati and Norfolk certified lists.
- **Words** (`scripts/seeding/copy/b2b-6.json`): our own short descriptions.
- Trades, cleaners, guards, drivers and event companies without a public address say "Comes to You". Office businesses without one show their town only.

All the other seeding rules from [507](507-seeding-tools.md) still apply: a current certification, its own working website that matches the record, no owner names, no copied text or photos, and a street or phone only if its site shows it.

## Run
```
npx tsx scripts/seeding/pins.ts --batch=b2b-6
npx tsx scripts/seeding/build.ts --source=nyc-sbs,delaware,cincinnati,norfolk --batch=b2b-6
npx tsx scripts/seed-launch-listings.ts --yes --file=scripts/data/national/b2b-6.json --manifest=<list.jsonl>
```

## Checked
- 25 drawn at random and read against their sites: 24 right. One said "more than 20 years", which its site doesn't say; fixed.
- After that, every number, award, license and "Black-owned" claim in the batch was checked against its source.
- All 250 sites scanned for signs of closing or moving: none found.
- Staging: 250 added, and a second run added nothing.
- 19 Pages opened at phone size: right name, town and words, except that EatOkra, an app, shows "Online Only" instead of its town.
- Seven searches by kind, town or name find them.

## Release
Merging adds no Pages. Production needs the founder's OK on the batch.
Sources, counts and what was left out: [national-2027](../data/sourcing/national-2027.md).
