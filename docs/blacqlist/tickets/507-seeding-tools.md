# 507: Seeding Tools and the New York Pilot

**Founder, December 31, 2026:** approved the national seeding plan. Proof picked: a government record says Black-owned, any certification is current, and the business's own website works and matches.

## Why
Government lists hold thousands of Black-owned businesses, mixed with closed ones, dead websites, owners' names and home addresses. We need a repeatable way to keep the good ones and leave the private details behind.

## Change
Scripts only, in `scripts/seeding/`.

- **Collect** (`collect.ts`): reads a source, drops repeats and expired certifications, compares with every Page we have (drafts included), then visits each business's own website. It follows robots.txt, goes slowly and uses a plain client name.
- **Write** (`copy/<batch>.json`): our own short words for each business, checked against its website.
- **Build** (`build.ts`): makes the seed file and a review sheet. One problem stops the whole batch.
- **Pilot** (`scripts/data/national/nyc-1.json`): 100 New York businesses.

## Rules the Build Enforces
- The website works, carries the business's name, and matches its town, phone or line of work.
- A phone, street or founding year goes in only if the business shows it on its own site.
- Owner names, legal names and filed addresses from the list are never carried over. A founder is named only where the business's own website names them.
- Not already on the site, and certification not expired.

By hand: a street goes in only where people can walk in. Shared kitchens and offices get their town only.

## Run
```
npx tsx scripts/seeding/collect.ts --source=nyc-sbs --shoppers --in-cities
npx tsx scripts/seeding/build.ts --source=nyc-sbs --batch=nyc-1
npx tsx scripts/seed-launch-listings.ts --yes --file=scripts/data/national/nyc-1.json --manifest=<list.jsonl>
```
Raw downloads stay in `scripts/seeding/.work/`, which git ignores. They contain owners' names, so never commit them.

## Known Limit
Only the New York list is connected. Each new list needs its terms read first.

## Release
Merging adds no businesses. The pilot goes to production only on the founder's OK.
Sources and counts: [national-2027](../data/sourcing/national-2027.md).
