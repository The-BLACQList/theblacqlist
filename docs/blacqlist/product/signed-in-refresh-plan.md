# The BLACQList: Signed-In Refresh (Account, Business, Shop and Admin Pages)

**Status:** Done 2026-12-22. Tickets 417–432 built it, and 448–452 removed the old look. Tickets 430–432 and 452 are on `staging/shop` until the Shop opens. Written 2026-12-20; the rest of this doc is the plan as written.
**Source:** `main` at 98c60bf0 and `staging/shop` at 91990889, read-only.
**Goal:** Move every signed-in page onto the modern look of the Shop and the refreshed My Account home. That covers member, owner, seller, shopper and admin pages.
**Flag:** none any more. `FEATURE_SIGNED_IN_REFRESH` went on in Production on 2026-12-22, and was removed from the code (450, 452) and from Vercel the same day. Going back means promoting an earlier deployment.
**Follows:** `account-refresh-plan.md` (round 3, tickets 408–416).

---

## Where We Start

- **What has the new look today:** 3 signed-in pages: the `/account` home, `/account/look-preview` and part of `/dashboard`.
- **What doesn't:** about 100 pages still use the 2026-05 styling: `rounded-xl border-charcoal/10` cards, `text-2xl` headings, and a warm #F2F0EE ground (admin uses #F5F5F7). The same table markup is copied by hand across 17 admin pages.
- **Inventory:**

| Area | Pages | Branch |
|---|---|---|
| Member `/account` subpages | 18 | main |
| Owner `/dashboard`, including Insights | about 33 | main |
| Seller and shopper Shop pages | 10 | staging/shop |
| Shell: `SignedInFrame`, `SignedInShell`, `NavRail`, `lib/nav/rail.ts`, `lib/account/shellNav.ts` | 5 files | both |
| Admin | 36 on main, plus 10 marketplace pages on staging/shop | both |

---

## The Workshop and the Founder's Picks (2026-12-20)

- **Board:** https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy
  - v1 (1797780183-d2f2) showed the directions.
  - v2 (1797782744-076b) is the build reference, drawing one direction per template.
  - v3 (1797784243-4625) folds in Creative's v2 notes. **Build from v3.**
- **Templates:** Shell, List, Settings and Forms, Data (Insights), Inbox, Edit Product, Order Detail, and Admin Overview, Queue, Review, Detail and Analytics. Each is drawn in Filled, Thin and Empty, at 1440 and 390, next to the before shot.
- **Inputs:** all are in `software-agent-bundle/projects/theblacqlist/signed-in-workshop-2026-12-20/` and `creative-studio/projects/blacqlist-signed-in-refresh/reviews/`:
  - Creative's critique and accessibility review: v1 (S01–S20, T01–T25), v2 (U01–U20, W01–W10) and the v3 check;
  - the Brand Studio audit and its v2 re-check.
- **Founder's picks:**

| # | Decision |
|---|---|
| F1 | **Members and owners: M1 Quiet Header.** Insights also gets one summary card. |
| F2 | **Admin: C Ops Calm,** with Creative's fixes T04, T05, T07 and T11. B is dropped. The Claims queue is a real table. |
| F3 | **Every signed-in page moves to the cool ground #F4F4F7** when the flag flips, including the live My Account home. |
| F4 | **Admin decisions get a 10-second Undo** on Approve and Reject, for claims, receipts and reviews. Amended by DR-007 (founder, 2026-12-20): the 10 seconds pause on hover and focus, and decided items can be moved back to Pending. |
| F5 | **The board is the build reference.** The founder sees the real pages on Preview before the flip. |

- **Scores:** Brand Studio's v2 re-check scored M1 4.3 and C 4.4, both "Ship with exceptions". Creative's v3 check found that nothing blocks the build.

---

## Decisions

Creative's decision records stay PROPOSED until their operator confirms them. No ticket is marked as matching Creative's direction on the strength of a PROPOSED record.

| # | By | Decision | State |
|---|---|---|---|
| DR-001 | Creative | The kit follows the locked canon type scale. | Proposed, built into 417 |
| DR-002 | Creative, Brand Studio §9 | A row with no photo is type-led. No image slot, no lettered tiles, no avatar discs. #ECEBEF is a neutral only. | Ruled by Brand Studio |
| DR-003 | Creative | M1, plus one Insights summary card. | Matches F1 |
| DR-004 | Creative | Admin builds on A's tables inside C. | Superseded by DR-006 once confirmed |
| DR-005 | Creative | Chrome is not the dark moment. At most one dark content block per screen. | Proposed, built into 417 and 418 |
| DR-006 | Creative | Admin is C with fixes. | Proposed, matches F2 |
| DR-007 | Creative | Undo pauses on hover and focus, and decided items can be moved back to Pending. This amends F4. | **Founder confirmed 2026-12-20:** 10 seconds that pause on hover and focus, plus Move Back to Pending. |
| DR-008 | Creative | The Insights summary card states counts and periods only, never people, reach or causes. | Proposed, built into 424 |

**Studio rulings, settled:**
- **Q1:** eyebrows are Inter 600, 13px, +0.08em, caps. 12px is the floor, used for captions, table heads, pills and badges.
- **Q2:** #ECE8E1 becomes Inset #ECEBEF, used only where DR-002 allows.
- **Q3:** retire `docs/blacqlist/design/blacqlist-page-design-system.md` with a banner. Do not delete it.
- **Q4:** admin tables use 14px cells, 12px caps heads and rows of 44px or more. Each has a caption, column heads and a named action column. On phone, cards keep every column and show the evidence before the decision.
- **Q5:** four status pills, each an icon plus a word. The icons mean status only.
- **Q6:** shell chrome does not count as dark. At most one dark content block per screen. Overview's card turns white when nothing is waiting. The phone has one 56px bar.
- **Brand Studio N2:** no 15px step. Controls, labels and rail items are 16; secondary text is 14. This settles Creative's U06.
- **Brand Studio N3:** the Danger button may use #9E2A2A as an outline for destructive actions only (Reject, Delete). It is never filled, and it is always paired with a Near-Black Primary.
- **Copy:** keep "All" as the first filter chip, with its count. Keep "All Time" as a period label, but only where the number really covers all time; otherwise write "Since {Month Year}". Keep "Get Verified", which is test-bound.

---

## Build Rules

These come from Creative's and Brand Studio's notes. Every ticket follows them, and each ticket names the ones it touches.

**Type**
1. Use the canon scale:
   - Eyebrow: Inter 600 13 caps, +0.08em.
   - H1: Jost 500 40, or 32 on phone.
   - H2: Jost 500 28, or 24 on phone.
   - H1 and H2 are tracked +0.02em.
   - Section title in a card: Jost 500 20, normal tracking (U07).
   - Row and card title: Inter 600 16.
   - Body: Inter 400 16/1.5.
   - Meta: 14. Caption: 13.
2. 12px is the floor, for table heads, pills and badges only.
3. Weights stop at 600. That includes `b` and `strong` inside the kit (U05, N1).
4. There is no 15px token (N2).
5. Every sentence that explains something is body size, not 14 (U19, T25).

**Colour and Ground**
6. Ground is #F4F4F7 on every signed-in page. Line #E7E6EB. Edge #85838A for field, chip and secondary-button borders, which is 3:1 or better (T06, T16). Ink #1D1C1D. Charcoal #595758.
7. Amber #8F6600 is for links on light. Gold #C4A065 is used only on dark. Remove `light-gold`, `--tour-gold-light` and `hover:bg-light-gold`.
8. At most one dark content block per screen (Q6). On phone, the shell is one 56px bar.
9. Status hues appear only in the four status pills, plus the Danger outline (N3). Insights deltas are ink with an arrow.

**Shape and Layout**
10. Radii: 16 for features, 12 for cards, 8 for thumbnails, round for buttons and chips. There are no 6px or 2px parts (U18).
11. One Primary per screen area. Per-row actions are secondary (S14).
12. Selection is a tint, a left edge and 600 weight, never a box (S13).
13. No page scrolls sideways at 320, 390 or 1440. A fixed first column stacks on phone (T03).
14. Under about 360px, a time or value gets its own line, never one word per line (U13, S10).
15. Anything sticky sets `scroll-padding` to its height plus 8px. A sticky decision bar on desktop sets `scroll-padding-bottom` (T04, Z02). The decision bar never sticks on short screens.

**Access**
16. Every target is 44px or more, chips, pills and toggles included (T17).
17. Focus uses the two-tone `FOCUS_RING`, on `:focus-visible` only (U12).
18. Every control is a real `<button>` or `<a>`. The board draws 92 of them as spans; the build must not (v3 note a).
19. An accessible name starts with the visible words, e.g. "Open Full Size: Brown Sugar Babe Receipt" (W02). Repeated actions carry their item (`actionName`).
20. Visual headings are real headings (T10).
21. A visually hidden table always sits inside a visually hidden `div`, never with the class on the table itself (U01).
22. Charts put their axis text in HTML at 13px or more, and their values in a hidden table that names the weekday (S01, T01).
23. Star ratings say "4 of 5" in text, with empty stars outlined in Charcoal (T12). Progress bars have a 1px outline at 3:1 or more (T13). The toggle off state has a 3:1 edge (T18).
24. An image has alt text that says what it shows. The build uses the real listing or product photo, or none (N6). A receipt is "Receipt from {Place}, {Amount}, {Date}" (T20).

**Forms (FormSection)**
25. Hints sit as text under the label, never as placeholders.
26. Mark the few optional fields "Optional".
27. One error style: a 2px #9E2A2A border, an icon and text under the field tied by `aria-describedby`, `aria-invalid`, and a summary at the top on submit with `role="alert"` that links to each field.
28. Toggles are `role="switch"` with `aria-checked`, and the whole row is the target.
29. Checklists say Done or Missing in words, in Ink, never with the Approved pill (W04).
30. "More Options" is a disclosure button with `aria-expanded`.
31. Every field has a programmatic name. The inbox composer is named "Message", not just a placeholder (v3 note d).

**Copy**
32. Title Case for headings, buttons, nav and labels. Always "The BLACQList".
33. No reassurance sentences ("All Clear", "Every Queue Is Empty"). Use plain counts: "No Claims Waiting", "Nothing Is Waiting".
34. No parentheses in labels; use "·". Show no zero counts in brackets: "To Review", not "To Review (0)".
35. Status words are Title Case, never raw values like "active".
36. Facts are tags ("Ship in 2 Business Days", "Name Matches", "Waiting 5 Days"). Pills are for status only (U09, T19).
37. Write for every input method: "Choosing Mark Shipped", not "Clicking" (U17).
38. Metric labels say what they count. See the metrics table below.

**Empty and Thin**
39. In Empty, rail counts and chips follow the state. Show no zero chips other than the active one, and a single empty card with one Jost line, one sentence and at most two actions (S15).
40. In Empty, drop zero stat tiles. Where a zero must show, set it in ink.

---

## Wording That Tests Depend On

Keep these names, or change the test in the same PR.

| Label | Test | Rule |
|---|---|---|
| Make Link · Make a Link | `e2e/admin-tester-links.spec.ts` | Keep |
| Mark Triaged | `e2e/report-problem.spec.ts:86` | Keep |
| Approve Claim · Reject Claim, then Confirm Rejection | none | Keep |
| Approve Receipt · Reject Receipt | `tests/receipt-lifecycle-293.test.ts` binds the form actions only | Today's buttons say Approve and Reject; add "Receipt" |
| A "Pending Entities" link with its count as the 2nd `<p>`, the "Review Submissions" link, and the text "waiting for review" | `e2e/admin-entities.spec.ts:110-120` | Keep |
| Get Verified | `tests/signed-in-shell.test.ts:78` | Keep |
| Bare "Approve" on Shop product review | staging `e2e/product-review.spec.ts:181` (`exact`) | Keep on the Shop, or move the spec to a data hook in the same PR |
| Owner rail: Home, Edit Page, Insights, Plan, Products, Services; "Last 30 Days", "Last 7 Days", h1 "Insights" | `e2e/owner-dashboard.spec.ts:145-229` | Keep |
| Rail "Category Requests" | rail is test-bound | Overview's card uses the rail's noun (U10) |

**Source-reading unit tests that must keep passing:**
- `admin-pending-counts`
- `admin-nav-groups`: group order, `aria-expanded`, `aria-label="Close Menu"`
- `receipt-lifecycle-293`: `role="status"`, never "verified"
- `problem-reports`: status keys, no em dash
- `admin-entities-search`
- `admin-tester-reflections`
- `unlisted-businesses`: "Couldn't load the list."
- `form-input-preservation`
- `account-refresh-look-408`: ≥12px, no `light-gold`
- `signed-in-shell`: `<RailTitle>`, `<NavRail`, `testIdPrefix="account-nav"`

---

## What the Metrics Count

| Label | What it counts | Period |
|---|---|---|
| Page Views | `page_view` events: every server render, owner visits included. Not people. | Chosen period |
| Taps on Your Page | `cta_click`, `hero_cta_click`, `action_bar_cta_click` and storefront item clicks. The tile says how many came from the storefront. | Chosen period |
| New Saves · Shares | `save_toggled` events that add a save (count only those, never unsaves; v3 note c) · `share_initiated` | Chosen period |
| Total Views | `listings.view_count`. Nothing writes it. | **Hidden**; the bug is noted in 424 |
| Busiest-day card | `entity_analytics_daily.page_views` averaged by weekday | Last 30 days |
| Saves · All Time | `listings.save_count`, kept by a trigger: +1 on save, −1 on unsave. It is the number saved now. | Now |
| Reviews · All Time | `listings.review_count`, recounted by a trigger from published reviews | All time |
| Storefront: Item Views · Item Clicks · Top Items | The insights function's product and service rows. Shown only while the Shop is open and the page has items. Clicks before 2026-11-21 were never recorded. | Chosen period |
| Members · All Time | `profiles` rows | All time |
| Places Listed · All Time | Published, not-deleted listings | All time |
| Searches With No Match · 7 Days | `search_events`, which logs only empty or rescued page-1 searches | Fixed 7 days |
| Top Empty Searches · Most Viewed Pages | `search_events` · the sum of page views | Fixed 30 days |
| Top Cities by Listings | Published listings per city. They must add up to Places Listed or less. | All time |
| Overview counts | `pendingCounts.ts`, one per queue | Now |

---

## Seams With Live Pages

| Seam | Today | With the flag on | Ticket |
|---|---|---|---|
| Ground | Account and Business #F2F0EE (`SignedInFrame.tsx:13`), Admin #F5F5F7 (`app/admin/layout.tsx:29`), Shop #F4F4F7 | All #F4F4F7 | 418, 426 |
| My Account home | `FoundForYou.tsx:115` sets #F4F4F7 inside the warm frame | One ground | 418 |
| Rail | Jost caps, gold group name and dot, rotating chevron (`NavRail.tsx:220-244`) | No change | None |
| Phone header | Two dark bars, 56 + 60 = 116px | One 56px bar | 418 |
| Desktop top bar | The live site header | Not redesigned here. Its "KR" initials disc goes to whoever next touches the header (N5). | None |
| "Visit the Shop" | Gold pill on light (`empty-state.tsx:44` → `cta-button-group.tsx:31,46,57`) | Near-Black Primary | 430 |
| "To Review (0)" | staging `admin/marketplace/review/page.tsx:285` | No count at zero, no brackets | 432 |
| Lowercase statuses | `AdminStatusBadge.tsx:52-53`, `dashboard/services/page.tsx:171`, `dashboard/pages/page.tsx:61` | `StatusPill` in Title Case | 417, 425, 426 |
| Shop flip | One flag, read on both branches | Main pages flip with the flag. Shop pages take the look in 430–432 and go live with the Shop. | 430–432 |

---

## How One Flag Covers About 100 Pages

- Add `signedInRefresh` → `FEATURE_SIGNED_IN_REFRESH` to `lib/env.ts` (`FeatureFlag`, `FEATURE_FLAG_ENV_VARS`), following `accountRefresh`.
- Add `@custom-variant look-new (&:where([data-look=new], [data-look=new] *));` to `app/globals.css`.
- `SignedInFrame` and `app/admin/layout.tsx` read the flag on the server and set `data-look="new"`.
- The kit's default classes reproduce today's look, and its `look-new:` classes carry the new one. A page can move onto the kit with no visible change while the flag is off. Check this with flag-off screenshots before and after.
- A page branches on `isFeatureEnabled('signedInRefresh')` only where the pick changes its structure, as 408–412 did.

---

## Tickets (one PR each, founder OK per PR)

| # | Ticket | Branch | Depends on |
|---|---|---|---|
| [417](../tickets/417-signed-in-look-kit.md) | Look kit and flag | main | none |
| [418](../tickets/418-signed-in-shell.md) | Shell: ground, one phone bar, drawer, page header | main | 417 |
| [419](../tickets/419-signed-in-member-lists.md) | Member list pages | main | 418 |
| [420](../tickets/420-signed-in-member-settings-inbox.md) | Member settings, notifications and messages | main | 418 |
| [421](../tickets/421-signed-in-spending-collective.md) | My Spending and The Collective | main | 418 |
| [422](../tickets/422-signed-in-owner-home-pages-plan.md) | Owner home leftovers, Pages, Plan | main | 418 |
| [423](../tickets/423-signed-in-owner-tools.md) | Owner page tools through one `ToolPage` | main | 418 |
| [424](../tickets/424-signed-in-insights.md) | Insights | main | 418 |
| [425](../tickets/425-signed-in-owner-inbox-receipts-catalog.md) | Owner messages, receipts, products and services | main | 420, 423 |
| [426](../tickets/426-signed-in-admin-onto-kit.md) | Admin onto the kit, no change with the flag off | main | 417 |
| [427](../tickets/427-signed-in-admin-overview-analytics.md) | Admin Overview and Analytics | main | 426 |
| [428](../tickets/428-signed-in-admin-queues-undo.md) | Admin queues and review pages, Undo | main | 426 |
| [429](../tickets/429-signed-in-admin-tables-forms.md) | Admin content tables, forms, users, Testers, Email Preview | main | 426 |
| [430](../tickets/430-signed-in-seller-pages.md) | Seller pages | staging/shop | sync, 423 |
| [431](../tickets/431-signed-in-shopper-pages.md) | Shopper pages | staging/shop | sync, 419 |
| [432](../tickets/432-signed-in-admin-marketplace.md) | Admin marketplace pages | staging/shop | sync, 428 |

**Order:**
- 417, then 418. Then member and owner tickets can stack, as 408–412 did.
- 426 can start after 417, in parallel with 418.
- 430–432 come after a main → staging/shop sync PR, merged with `--merge`, never squashed.
- 415 and 416 are built on the new kit, so they aren't restyled twice.

---

## Checks

**Each PR:**
- `tsc --incremental false`, unit tests, lint.
- CI e2e. Run the admin e2e specs locally against staging, since CI doesn't run them.
- `a11y.spec.ts` and `contrast.spec.ts`, with the flag on and with it off.

**Visual:**
- Flag-off screenshots of every touched page match the before shots.
- Flag-on screenshots are checked against board v3 and the build rules above.
- Each page is checked:
  - at 320, 390 and 1440;
  - in Filled, Thin and Empty;
  - with no sideways scroll;
  - with no text under 12px;
  - with targets of 44px or more.

**Walks:** a local walk kit per ticket (`qa/walk-4xx-…`). Shop pages are walked on local `next dev` with staging data.

**Before the flip:**
- The founder walks every role at both widths on Preview.
- Creative and Brand Studio re-check the built pages.
- Neither the board nor Creative's v3 check covered contrast, focus order or a full copy review. Those are re-checked on the built pages before the flip.

---

## Flip

- Set `FEATURE_SIGNED_IN_REFRESH=true` in Vercel Production on the founder's OK, then redeploy.
- Record the rollback deploy id.
- A cleanup ticket afterwards removes the old-look default classes and the branches.
