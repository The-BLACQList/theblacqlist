# 509: Institutions Batch

**Founder, December 31, 2026:** "yes, and continue" to building the Black Institution label (508) and going on with the seeding.

## Why
Historically Black colleges, Black museums, theaters, nonprofits and credit unions belong on The BLACQList, but nobody owns them privately. The proof we ask of a business ("Black-owned", and by whom) doesn't fit them.

## Change
Scripts and a data file only.

- **Proof** (`scripts/seeding/proof.ts`, `web.ts`): an institution is one of four kinds.
  - **College:** on the federal list of historically Black colleges.
  - **Credit union:** on the federal list as serving Black Americans.
  - **Nonprofit:** in the IRS records, and its own words say it is Black-led or devoted to Black communities, history or culture.
  - **Public:** run by a city, state or university, with the same words on its own site.
- **Build** (`rows.ts`, `build.ts`): these rows get the Black Institution label. Businesses keep Black-Owned.
- **Batch 5** (`scripts/data/national/institutions-5.json`): 247 places in 34 states, DC and the U.S. Virgin Islands.

All the other seeding rules from [507](507-seeding-tools.md) still apply: its own working website, dated activity in 2025 or later, no copied text or photos, and a street or phone only if its site shows it.

## Run
```
npx tsx scripts/seeding/web.ts --batch=institutions-5
npx tsx scripts/seeding/pins.ts --batch=institutions-5
npx tsx scripts/seeding/build.ts --source=web --batch=institutions-5
npx tsx scripts/seed-launch-listings.ts --yes --file=scripts/data/national/institutions-5.json --manifest=<list.jsonl>
```

## Checked
- 25 drawn at random and read against their sites: 25 right, with one tagline made more exact.
- Staging: 247 added, and a second run added nothing.
- 18 Pages opened at phone size: right name, town, words and label. None says "Online Only".
- Searches for a college by name, "HBCU Atlanta" and "museum Seattle" find them.

## Release
Merging adds no Pages. Order for production: 508 merged and its migration run, then this batch on the founder's OK. Without the migration the database refuses the label.
Sources, counts and what was left out: [national-2027](../data/sourcing/national-2027.md).
