# 506: Get the Site Ready for National Seeding

**Founder, December 31, 2026:** "We're going on a seeding spree for theblacqlist… Every.Single.One" Picked the same day: everywhere in the US, with each business's own town shown.

## Why
The site was built for pages in our 13 cities and for fewer than 1,000 of them. A business in Baton Rouge would have gone live with no town on its card, and the seeder refused it outright. Past 1,000 pages, the newest ones would have dropped out of the sitemap with no error.

## Change
- **Town on the Page:** a business outside our cities shows its own town ("Baton Rouge, LA") on its card, Page, search title, share card and in Ask Cue. Online-only and national businesses still show no town.
- **Related listings:** a Page outside our cities suggests businesses in its own state first. A state typed as "ny" or "New York" shows and matches as NY.
- **One address per Page:** the address search engines keep is built from the Page itself. When its city opens later, old links still work and point to the new one.
- **Sitemap:** lists every published Page, however many there are. If the read fails it returns an error, not a list with Pages missing.
- **City category pages:** read every published Page. They stopped at 500.
- **Seeder:** `--file` and `--manifest` seed one batch. The whole file is checked before anything is added: town, state, category, proof, website, and at most 250 live Pages. Each Page added is written to the manifest, so the batch can be undone. A Page whose details fail is taken back out, and any error ends the run as failed.

## What Stays
- Pages in our 13 cities look the same and keep their addresses.
- Seeding is still add-only. Do-not-re-add marks, subcategories only and never featured all still apply.
- No emails or alerts go out for seeded Pages.

## Known Limit
- Pages outside our cities sit under `/online/` in the web address until their city opens.
- Saved lists and collection cards show no town for them (blank, not wrong).
- They have no map pin unless the batch gives one.

## Release
Code only. No database change, no setting to switch, and no businesses added. Each batch goes to production only on the founder's OK.

## Undo
Go back to the previous deployment. Do this only before a national batch is live, or those Pages lose their town.
