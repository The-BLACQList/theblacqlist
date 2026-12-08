# Ticket 338: Plan Card Copy

**Status:** Merged #486 `b24a69aa` 2026-12-08 (founder "merge now", in the freeze). Copy, one link and plan card spacing, no migration, no gate or limit change.

## Why

The founder read the plan cards on 8 Dec (D0):

- "starter on pricing also doesn't mention that you get the upgraded webpage listing experience. This is a huge selling point."
- "Free also doesn't describe its listing as a "basic" page, or something to indicate it isn't the premium customizable page layout experience from the demo."
- "1 extra button on your page, next to your main one" > "1 extra CTA button on your page."
- "Covers 1 of your pages" and "A Happening now post on your page and city page, 1 at a time": "reword/workshop, its unclear … We need to workshop these for user value clarity. Make sure this applies on the /dashboard/upgrade page as well."

Each line was workshopped with the founder. No "from our demo" in the line ("take it out or do better"): a link shows the example page instead. "On your city page" came out because the city Happening Now strip is behind a flag and not live.

## What Changes

| Where | Before | After |
|---|---|---|
| Free, line 1 | Your page with hours, contact info, and website | A basic page with hours, contact info, and website |
| Starter, first added line | (3rd) The full page, in the look you choose | The full customizable page, in the look you choose |
| Starter, under the bullets | — | **See an Example Page** → /example (on /pricing and /dashboard/upgrade) |
| Pages, Starter | Covers 1 of your pages | Upgrade 1 business page |
| Pages, Growth | Covers up to 2 of your pages | Upgrade up to 2 business pages, like a second location (Starter has 1) |
| Pages, Premium | Covers up to 3 of your pages | Upgrade up to 3 business pages (Growth has 2) |
| Buttons, Starter | 1 extra button on your page, next to your main one | 1 extra CTA button on your page |
| Buttons, Growth / Premium | Up to 2 / 3 extra buttons on your page (…) | Up to 2 / 3 extra CTA buttons on your page (…) |
| Posts, Starter | A Happening now post on your page and city page, 1 at a time | Promote a sale, event, or news at the top of your page, 1 post at a time |
| Posts, Growth / Premium | Up to 3 / 5 Happening now posts at a time (…) | Up to 3 / 5 promotions running at a time (…) |
| Starter AI line, pricing FAQ | … review replies, and Happening now posts … | … review replies, and promotions … |
| Compare grid labels | Full page layout · Extra buttons next to your main one · Happening now posts at a time · Review replies and Happening Now posts | Full customizable page · Extra CTA buttons · Promotions running at a time · Review replies and promotions |

Plan card files: `lib/stripe/plans.ts` (one list for /pricing, /dashboard/upgrade and Cue's plan help), `lib/stripe/planCompare.ts`, `app/(public)/pricing/page.tsx`, `app/(public)/pricing/PricingPlans.tsx`, `app/dashboard/upgrade/UpgradePlans.tsx`, `tests/plan-copy.test.ts`, `tests/plan-compare.test.ts`.

## No City Pages

The founder, after the first pass: "there are no city pages." Every claim of one comes out of the site copy:

| Where | Before | After |
|---|---|---|
| `/pricing` Featured Placement (card + FAQ), `/for-sponsors` | homepage, city pages, and category views | homepage, Discover, and category views |
| `/for-sponsors` City Spotlight | … on The BLACQList city pages where your audience already looks | … in Discover for your city, where your audience already looks |
| `/how-ranking-works` (2 places) | on a city page, a category, or the map · Browsing a city page, a category, or the map | (Discover, a category, or the map) · Browsing Discover, a category, or the map |
| Dashboard Happening Now card | … at the top of your page and on your city page: … | … at the top of your page: … |
| Dashboard analytics, Post Views | On your page and city pages | On your page |
| Tester tour, open a listing | from search, a city page, or a collection | from search, Discover, or a collection |

Code comments and test names that say "city page" (meaning `/discover/[citySlug]`) are left as they are.

## Easier Reading

The founder, with a /dashboard/upgrade screenshot: "we also want the plan features separated a bit more and the column to be a bit wider for ease of reading."

| Where | Before | After |
|---|---|---|
| `/dashboard/upgrade` page width | `max-w-4xl` (four cards about 210px each) | `max-w-6xl` (about 270px each); grid gap 4 → 5 |
| `/pricing` plan grid + compare table | `max-w-6xl` | `max-w-7xl` |
| Plan lines, both pages | `space-y-1.5` / `space-y-2` | `space-y-3`, `leading-snug` inside a line, so the gap between lines reads clearly |

## Left As Is

- Owner screens keep their own names ("Happening now" editor, "extra button" notes, downgrade notices). The pricing FAQ line about where the Write buttons are still names the dashboard's Happening now post.
- No entitlement changes: every number still comes from the same limit.

## Checks

- `npx tsc --noEmit`, eslint on changed files, `npx vitest run`.
- New tests: Free line 1 says basic; Starter's first added line is the full page (jobs and Shop open or closed); no plan line says "city page".
