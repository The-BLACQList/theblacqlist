# Ticket 419: Signed-In Refresh, Member List Pages

**Phase:** V1.5 · **Priority:** P1 · **Status:** Built, waits for the founder's OK
**Depends on:** 418.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

These pages use the List template. M1 rows are the strongest link to the live My Account home.

## Scope

1. Saved, Reviews, Receipts and its 5 subpages, Activity, Claims and Recommended move to `PageHeader`, `FilterTabs` and `ListRow`.
2. A row with no photo is type-led (DR-002). Real photos get alt text by `photoAlt`.
3. Stars say "4 of 5" in text (rule 23). Facts are tags.
4. Empty and Thin follow rule 39.

## Build Rules

From the plan's numbered rules: 10–14, 18–20, 23, 24, 33–36, 39.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-419-…` covers phone and desktop.

## As Built (2026-12-20)

- **Branching.** Each page reads `isFeatureEnabled('signedInRefresh')` and returns its new view before today's return. Today's markup is untouched. The new views live in `components/signed-in/member/` and use the new-look classes directly, because they only render with the flag on.
- **Shared parts.** `look.ts` (Primary, Secondary, Text Link, page column, `shortDate`: "Dec 14" this year, "Mar 2, 2025" otherwise), `Stars` ("Rated 4 of 5" in text, icons hidden), `ThinNote` (rule 39 Thin line plus one link).
- **Pages.**
  - **Saved Places:** chips "All Saved" plus each list (`?list=`). A list the member made but left empty still shows as a chip. Rows keep the website link, list picker and Save button. The Save button stays gold until gold removal (deferred, post-flip). The interests chips and the Weekly Edit sit outside the Empty card.
  - **My Reviews:** chips All, Owner Replied, Being Checked (`?show=`). Rows: place, "N of 5", status pill only when not live, a 2-line body, "Why: …" for Not Published, "Dec 14 · Owner Replied".
  - **My Receipts:** a Counted so Far tile; chips Counted, Waiting, Needs a Fix (`?show=`). The new, edit, counted and share subpages sit in a 640px column with "Back to Receipts". The reused `UnlistedInvite` and `ReceiptImageButton` keep their 12px lines. The edit form props are repeated in the flag branch.
  - **Recently Viewed** and **Recommended:** type-led rows. The website icon is dropped from these rows.
  - **My Claims:** chips All, In Review (pending and under review together), Approved, Rejected, Withdrawn. Header Primary "Claim a Page" → /claim. `ClaimWithdrawButton` takes optional `newLook` and `itemName` (a 44px Danger-outline button, aria-label from the place name). Without them it renders exactly as today. Withdraw still asks with `window.confirm`.
- **Receipts and The Collective.** The Collective is open in prod. The staging env file has `FEATURE_COLLECTIVE_OPEN` off, so a local server on staging settings shows Opening Soon on /account/receipts; the walk's `dev.sh` turns it on.
- **Tests.** `tests/signed-in-member-reviews-419.test.ts`, `-saved-419`, `-receipts-419`, `-lists-419`. Full suite green, tsc clean.
- **Walk** (`software-agent-bundle/projects/theblacqlist/qa/walk-419-2026-12-20`, local next dev on staging data, The Collective on as in prod):
  - Flag on: Empty, Thin and Filled at 320, 390 and 1440, plus the filters and the 4 receipt subpages. 75 shots, all pass: `data-look=new`, one h1, no sideways scroll, nothing under 12px, targets of 44px or more, at most one header Primary.
  - Flag off: all 10 pages give the same HTML as main.
  - Every seeded row was removed; the member's counts match before.

### Board Misses Fixed (2026-12-20)

The founder walked Preview and asked whether the pages matched the board. Four misses, fixed on this PR:

1. **Saved:** the save button was gold on white. It now uses a new `kit` surface on SaveButton: Near-Black when saved, an Edge outline when not. Every other page keeps its surface.
2. **Receipts:** the "Counted so Far" summary card is gone. On the board, only Insights has a summary card.
3. **Receipts:** the invite line under an unlisted receipt was small orange text. UnlistedInvite gets a `newLook` option: 16px body text and the kit's Amber text link. Without it, the markup is unchanged.
4. **Phones:** the floating Report pill covered row text.
   - It now hides below lg whenever the one bar is on the page (`.report-pill` in globals.css).
   - The Menu drawer offers **Report a Problem** instead, through the same report bridge The Collective uses. Focus goes to the dialog, then back to Menu when it closes.
   - On desktop the pill is unchanged.

The walk checks all four in the browser at 390 and 1440. The flag-off pages still match main's HTML.
