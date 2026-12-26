# 485: Where Claims and New Pages Came From

**Founder, 23 Dec 2026:** yes, start building. The same day: yes to the policy words below, the table on staging and production, and the merge, once #722 was live.

Marketing asked for this: weekly claims by source, live by Fri 15 Jan 2027.

## What it does

- Uses the cookie we already set, `bl_ft`: the first outside visit wins, kept 30 days (ticket 234).
- The cookie now also keeps `utm_content`, and is set for signed-in visitors too. Older cookies still read.
- Stripe, Supabase and Vercel don't count as the website that sent someone.
- A new claim, or a new business page made by its owner, saves one row: the four tags and the name of the website. No tag saves as `none`.
- A failed save never stops a claim or a page. It is only logged.

Table: `acquisition_sources`, in `supabase/migrations/20270119000000_acquisition_sources.sql`. No signed-in or signed-out visitor can read or write it.

## The weekly totals

`pnpm ops:claim-sources`, run by us with the production keys. It writes counts only, to `docs/blacqlist/ops/reports/` (git-ignored). Testers and the team are left out. `none` means no tag; `unknown` means made before this shipped.

## Limits

- Apps such as Instagram open links in their own browser. Someone who taps there and claims later in Safari reads as `none`.
- One browser, one first source: a second campaign within 30 days isn't counted.

## Before the merge

1. **Policy words (GATE-PUBLISH).** The policies say the source is saved with an account, and don't name `utm_content`. Applied after PR #722, with `COOKIE_POLICY_UPDATE` and `PRIVACY_PROVIDERS_UPDATE` on the day it goes live.
   - **Cookie Policy, Where You Came From:** "If you create an account, claim a page or add a business, we save it with that, so we can learn which outreach brings people in. It is never shared with anyone or used for advertising."
   - **Cookie Policy, bl_ft:** "the campaign tags in the link you followed (utm_source, utm_medium, utm_campaign and utm_content) and the name of the website that sent you, …" (the rest is unchanged)
   - **Privacy Policy, Information Collected Automatically:** "When you create an account, claim a page or add a business, where you came from: the campaign tags in the link you followed to our site (utm_source, utm_medium, utm_campaign and utm_content) and the name of the website that sent you, such as instagram.com, but not the full address of that page. We keep this with your account, claim or page to learn which outreach brings people in, and we never use it for advertising"
2. **Migration (GATE-DATA),** staging then production, before the code is live there. It only adds a table.

Undo: revert the code, then `DROP TABLE IF EXISTS acquisition_sources;`.

## Checks

`tests/signup-source.test.ts`, `tests/claim-sources-485.test.ts`, `tests/migrations/acquisition-sources.test.ts`, plus the claim and new-page action tests.

**Merged:** #733 `6b0af4e5`, live 24 Dec 2026.
