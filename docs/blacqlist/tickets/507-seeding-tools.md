# 507: Seeding Tools and the First Four Batches

**Founder, December 31, 2026:** approved the national seeding plan. Proof picked: a government record says Black-owned, any certification is current, and the business's own website works and matches.

## Why
Government lists hold thousands of Black-owned businesses, mixed with closed ones, dead websites, owners' names and home addresses. We need a repeatable way to keep the good ones and leave the private details behind.

## Change
Scripts only, in `scripts/seeding/`.

- **Collect** (`collect.ts`): reads a source, drops repeats and expired certifications, compares with every Page we have (drafts included), then visits each business's own website. It follows robots.txt, goes slowly and uses a plain client name.
- **Write** (`copy/<batch>.json`): our own short words for each business, checked against its website.
- **Pins** (`pins.ts`): finds the map pin for each street with the US Census address service. It keeps a pin only when house number and ZIP match.
- **Build** (`build.ts`): makes the seed file and a review sheet. One problem stops the whole batch.
- **Undo** (`undo.ts`): hides a batch by the list the seeder wrote. Pages claimed, edited or reviewed since are left alone.
- **Seeder:** now saves the map pin when a batch gives one.
- **Pilot** (`scripts/data/national/nyc-1.json`): 100 New York businesses.
- **Batch 2** (`scripts/data/national/shoppers-2.json`): 175 shopper-facing businesses from the New York City, Delaware, Cincinnati and Norfolk lists.
- **Batch 3** (`scripts/data/national/pros-3.json`): 208 lawyers, health practices, artists and more. 160 come from the New York City, Delaware and Norfolk lists, and 48 from web research.
- **Batch 4** (`scripts/data/national/places-4.json`): 209 bookstores, banks, inns, farms, wineries, and beauty, health and home businesses, all from web research.
- **Web research** (`web.ts`, `proof.ts`): for businesses no list names. It opens each proof page again and looks for the exact words.

## Rules the Build Enforces
- The website works, carries the business's name, and matches its town, phone or line of work.
- A phone, street or founding year goes in only if the business shows it on its own site.
- Owner names, legal names and filed addresses from the list are never carried over. A founder is named only where the business's own website names them.
- Not already on the site, and certification not expired.
- A web find needs words saying Black-owned (or that the owner is Black), its owner named, and activity in 2025 or later. Medical and dental owners must be active in the federal clinician registry.
- Every button opens the business's own website, or calls it if the button says Call Us.
- Every button is one the site allows.

By hand: a street goes in only where people can walk in. Shared kitchens and offices get their town only. "Comes to You" is only for businesses that deliver, cater or travel. "Online Only" is only for businesses that sell by mail or online; if unsure, show just the town.

## Run
```
npx tsx scripts/seeding/collect.ts --source=nyc-sbs --shoppers --in-cities
npx tsx scripts/seeding/pins.ts --batch=nyc-1
npx tsx scripts/seeding/build.ts --source=nyc-sbs --batch=nyc-1
npx tsx scripts/seeding/build.ts --source=nyc-sbs,delaware,cincinnati,norfolk --batch=shoppers-2
npx tsx scripts/seeding/web.ts --batch=pros-3
npx tsx scripts/seeding/build.ts --source=nyc-sbs,delaware,norfolk,web --batch=pros-3
npx tsx scripts/seeding/web.ts --batch=places-4
npx tsx scripts/seeding/build.ts --source=web --batch=places-4
npx tsx scripts/seed-launch-listings.ts --yes --file=scripts/data/national/nyc-1.json --manifest=<list.jsonl>
npx tsx scripts/seeding/undo.ts --manifest=<list.jsonl> --yes
```
Raw downloads stay in `scripts/seeding/.work/`, which git ignores. They contain owners' names, so never commit them.

## Known Limit
Four lists are connected: New York City, Delaware, Cincinnati and Norfolk. Each new list needs its terms read first.

## Release
Merging adds no businesses. Merge 506 first. Each batch goes to production only on the founder's OK. New colleges, museums, credit unions and nonprofits wait for the founder's label choice.
Sources and counts: [national-2027](../data/sourcing/national-2027.md).
