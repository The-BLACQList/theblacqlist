# Ticket 408: My Account Round 3, the Flag and the Shared Look

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** none.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_ACCOUNT_REFRESH`.
**Decision record:** founder, 2026-12-19, My Account round 3: C for members, Blend 1 for owners and sellers, habits G0, G1, O1, O2 ([plan](../product/account-refresh-plan.md)). Board: https://claude.ai/artifact/Q1TEJEJaPuz1Rhbdr3W7Df
**Creative:** Blend 1 recheck pending; its build blockers are added here before work starts.

## Why

The round 3 pages share a few pieces, and Creative's review (R01, R03, Y01, DR-010, DR-011) set the rules for them.

## Scope

1. **Flag:** `accountRefresh` → `FEATURE_ACCOUNT_REFRESH` in `lib/env.ts` (`FeatureFlag`, `FEATURE_FLAG_ENV_VARS`). It follows the default: on in Preview, off in Production. Pages that read it stay dynamic.
2. **One radius family for account cards:** retire the mixed 6px / 2xl / 3px. Use the Shop's card radius.
3. **12px floor:** no text under 12px on any account surface, chrome included.
4. **`ProgressBar` (DR-010):** ink #08080A on a #DDDCE2 track with a 1px #8A8890 inset outline. The value is in words beside it ("5 of 8 Done"), with `role="progressbar"` and `aria-valuetext`. Never gold on light.
5. **Find card with no photo (DR-011):** type-led, with a muted eyebrow, the reason at 22px, the name once, one fact, and no overlay. Never a dark monogram.
6. **Scrim on photo heroes:** #08080A at .92/.88, rising to 56% height (Y01).

## Done When

- The components have unit or render tests.
- Nothing changes on any page while the flag is off.

## Creative Notes (v2 review, 12-19)

Source: Creative review notes, `creative-studio/projects/blacqlist-my-account/reviews/2026-12-19-r3-v2-notes-for-software.md` (12-19). Folded in as build requirements; DR-012/013/014 stay PROPOSED until Creative confirms.

- **A1 Focus ring:** two-tone, so it holds on #08080A and on gold buttons. Built as `FOCUS_RING`.
- **A2 Targets:** every target is at least 44px (`TARGET`). Today Save is 32px and small buttons 36px; 409–416 use `TARGET`.
- **A3 Photo alt rule:** empty alt when the place is named right beside the photo; otherwise the owner's caption; otherwise "Photo From {Place}". Built as `photoAlt`.
- **A4 Headings:** each section opens with a real h2 (`SectionHeading`), the no-cover O1 slot included.
- **A5 Action names:** repeated actions carry their item ("Mark Shipped, {Item}", "See More: {Section}"). Built as `actionName`.
- **Z01 (board fault, must not carry into build):** a label over a photo is white on `Scrim`, never grey. Scope any step or state colour rule to its own label so it can't reach photo labels.
- **Z02 (board fault, must not carry into build):** a focused control is never hidden under a sticky bar. Any sticky header sets `scroll-padding-top` to its height plus 8px.
