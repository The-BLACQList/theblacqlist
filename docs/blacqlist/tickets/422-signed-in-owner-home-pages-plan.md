# Ticket 422: Signed-In Refresh, Owner Home Leftovers, Pages and Plan

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged, PR #675 (founder OK 2026-12-21)
**Depends on:** 418.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

The owner pages that 408–412 did not reach.

## Scope

1. Pages list: `ListRow` and `StatusPill`. The raw "active" at `dashboard/pages/page.tsx:61` goes.
2. Plan and Upgrade pages use `Card`, one Primary per area, and 14px or more for plan text (ticket 275).
3. Whatever is left of the old owner home styling moves onto the kit.

## Build Rules

From the plan's numbered rules: 10, 11, 32, 35.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-422-…` covers phone and desktop.

## As Built (2026-12-21)

All of it is behind `FEATURE_SIGNED_IN_REFRESH`. With the flag off, every page renders exactly as on main: new views are separate components, and shared parts take a `fresh` prop (default false) that keeps today's class strings untouched.

**Pages**

| Page | New look | Flag off keeps |
| --- | --- | --- |
| `/dashboard` (Business Home) | `OwnerHome.tsx` blocks: header with a StatusPill and plan Tag, Needs You ("Nothing Is Waiting"), Last 30 Days StatTiles, the locked snapshot for Free, Finish with an outlined progress bar and a See All Steps Disclosure (Done or Missing in words), Write with AI, the plan strip, Other Pages. Share, Quick Actions, Post a Job and Free Month on the kit. | Today's home |
| `/dashboard` (no pages) | PageHeader "My Business" with the kit empty state (one Primary: Find My Business to Claim) or the "Your Claim Is in Review" card | Today's empty state |
| `/dashboard/pages` | `PagesView`: ListRows, a Title Case StatusPill per page (Live, In Review, Draft; the raw status word is gone), View Public Page and Edit as Secondary | Today's list |
| `/dashboard/upgrade` | PageHeader, Free Month card, Plan Pages, plan cards (Line border, current plan edged in ink, Current Plan / Most Popular chips, ink bullets, 14px or more), Monthly/Annual toggle at 44px, Compare Every Plan with Inset shading | Today's page |
| `/dashboard/upgrade/success` | White card, ink check, Go to Dashboard (Primary) and View Plan Details (Secondary) | Today's card |

**Primaries (rule 11):** Home has one per area: the header (View Live Page, or Edit Page when the page isn't Live), Finish's next step, Share, and Update Card only when payment is due. Upgrade's only Primary is the highlighted plan's button.

**No gold on light:** removed from every touched page, including `PlanCompareTable` and `BillingCycleToggle` (both with `fresh`; `/pricing` passes nothing and is unchanged).

**Left as is**

- `ExplainNumbers` (Explain My Numbers on Home) lives in the Insights folder and goes with 424. Its only gold is a hover border.
- `ClaimTrialButton` keeps its look (tester-only free month).
- "See our Terms." on the plan cards is a link inside a sentence, exempt from the 44px rule.

**Tests**

- `tests/signed-in-owner-pages-plan-422.test.ts` (15): My Pages shows Live and In Review pills and never the raw word; the empty state, plan strip, plan cards and Plan Pages render the kit with `fresh` and unchanged without it; at most one Primary across the plan cards; every touched page branches on the flag; the new views have no gold, no em dash, no bare BLACQList and nothing under 12px.
- business-home, owner-plan, plan-text-size, upgrade-free-month-hold, owner-share-359, page-todos, jobs-entry-points, storefront-follows-shop, tour-upgrade-end and terms-paid-plans pass unchanged.
- Full vitest: 432 files passed, 47 skipped. `tsc --noEmit --incremental false`: 0 errors.

**Walk** (`qa/walk-422-2026-12-21`, local `next dev` on staging data, no rows seeded)

- Accounts: Filled `e2e-owner@test.local` (3 Live pages), Mixed `saved-lists-test@…` (Live, In Review, Draft), Empty `supporter@test.blacqlist.dev` (no pages; Upgrade sends to the empty home, Success sends to My Account as today).
- Flag on, 320 / 390 / 1440, Home, My Pages, Upgrade, Success: 33 checks pass. data-look new, the right view, one h1, no sideways scroll, nothing under 12px, targets 44px or more, no gold at rest, no raw status word. Edit opens the editor.
- Flag off: all 12 account × page HTML snapshots match `origin/main`.
- Staging analytics counts match before and after.


### Founder Walk Fixes (2026-12-21)

- **What's Left on Your Page:** Home shows the next 3 open steps. The rest fold under "+N More" (PageToDoList `plusLabel`, ink, not gold). This is on the refresh only. My Account's When You Have Time keeps "See N More Steps".
- **Quick Actions:** now sits right under the header, above Needs You. This is on the refresh only. With the flag off, the order is still main's.
- **Walk:** on 36/36 (Quick Actions second, What's Left 3 rows + "+10 More" on the filled account). Off 12/12 identical to main. Staging events unchanged.
