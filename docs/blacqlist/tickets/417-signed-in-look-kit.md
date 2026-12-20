# Ticket 417: Signed-In Refresh, the Flag and the Look Kit

**Phase:** V1.5 · **Priority:** P1 · **Status:** Built, awaiting founder OK
**Depends on:** none.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

About 100 signed-in pages copy the same cards, headings and tables by hand. One kit lets each page move to the new look behind a single flag, with no change while the flag is off.

## Scope

1. **Flag:** `signedInRefresh` → `FEATURE_SIGNED_IN_REFRESH` in `lib/env.ts` (`FeatureFlag`, `FEATURE_FLAG_ENV_VARS`). Default: on in Preview, off in Production.
2. **Variant:** `@custom-variant look-new (&:where([data-look=new], [data-look=new] *));` in `app/globals.css`. Kit defaults reproduce today's look, and `look-new:` classes carry the new one.
3. **Tokens in `components/account/refresh/look.ts`:** the type scale (rules 1–5, no 15px step), Ground #F4F4F7, Line #E7E6EB, Edge #85838A, Inset #ECEBEF, Ink #1D1C1D, Charcoal #595758, Amber #8F6600, Near-Black #08080A, Gold #C4A065 (dark only), Danger #9E2A2A (N3 outline only). Name the rail exception: Jost 500 tracked caps.
4. **Components:** `PageHeader`, `Card`, `ListRow` (from `member/AccountRows`), `EmptyState` (rule 39), `Notice`, `FilterTabs` ("All" first, with its count), `DataTable` (Q4: caption, column heads, row header, named action column, phone cards that keep every column), `StatTile` (no zero tiles in Empty; ink deltas with an arrow), `FormSection` (rules 25–31), `StatusPill` (four kinds, icon plus Title Case word), `Tag` (facts), `Toast` (`role="status"` region on the page from load).
5. **Kit CSS:** `b, strong` stop at 600. Focus with `FOCUS_RING` on `:focus-visible` only. A `VisuallyHidden` wrapper that is always a `div`, for hidden tables (rule 21).
6. **Gallery:** `/account/look-preview` shows every kit part with admin samples, plus the "No Gold on Light" rule.
7. **Clean-up:** ~~remove `light-gold`, `--tour-gold-light` and `hover:bg-light-gold`~~ (moved, see below). Put a "Retired" banner on `docs/blacqlist/design/blacqlist-page-design-system.md` pointing to the canon and the gallery (Q3). Do not delete it.

## Gold Removal Moved to the Post-Flip Clean-Up

`light-gold` and `--tour-gold-light` have about 230 uses across about 150 files, including public pages, the site tour CSS and the Verified badge (`components/ui/status-badge.tsx`). Removing them now would change pages while the flag is off. So 417 keeps them out of the kit, with a guard test over `components/signed-in` (`tests/signed-in-kit-417.test.ts`), and the removal moves to the clean-up ticket after the flip.

## As Built

- Kit: `components/signed-in/kit/` (`PageHeader`, `Card`, `ListRow`, `EmptyState`, `Notice`, `FilterTabs`, `DataTable`, `StatTile`, `FormSection` with `Field`, `ErrorSummary` and `Checklist`, `Switch`, `Disclosure`, `StatusPill`, `Tag`, `Toast`, `VisuallyHidden`).
- Gallery: `components/signed-in/gallery/`, shown at the end of `/account/look-preview` only while `FEATURE_SIGNED_IN_REFRESH` is on, with a New Look / Today switch.
- `AdminStatusBadge` exports its map as `ADMIN_STATUS`, so `StatusPill` draws today's badge with the flag off.
- `FormSection`, `Switch`, `Disclosure`, `Checklist`, `ErrorSummary` and `Tag` are new-look only: pages use them inside their flagged branch.

## Build Rules

From the plan's numbered rules: All of 1–40; this ticket is where they become code.

## Done When

- Every kit part has a render test, including FormSection error and switch states, and the hidden-table wrapper.
- Nothing changes on any page while the flag is off.
- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-417-…` covers phone and desktop.
