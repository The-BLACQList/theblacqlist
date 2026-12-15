# Ticket 363: Pick Up Where You Left Off, a resume card on My Account

**Phase:** V1.5 · **Priority:** P2 · **Status:** In progress, `staging/shop`
**Depends on:** 361 (the habits flag), 219 (Shop lists), 222 (product drafts).
**Gates:** behind `FEATURE_HABITS`. The Shop list row also needs `FEATURE_MARKETPLACE_OPEN`, and the draft product row needs `FEATURE_CART`. Ships to `staging/shop` and reaches production with the Shop.
**Decision record:** founder, 2026-12-15: habit scope "Above + Weekly Edit". Plan: `docs/blacqlist/product/habit-plan.md`, B3.

## Why

A member who comes back should land one tap from the thing they were in the middle of, not on a blank home. This is the cheapest habit loop in the plan: it uses data we already keep and sends nothing.

## Scope

- **`lib/account/resume.ts`:** `loadResume` reads up to three rows, each on its own, so a failed read drops just that row:
  - **Draft product** (sellers with the Shop and cart on): the newest product not yet live or archived. "Finish {name}", to its edit page.
  - **Shop list** (Shop open): a list with at least one line, never shopped or last shopped over 7 days ago. "Shop Your List: {name}", "N lines waiting."
  - **Last viewed:** the newest business page viewed in the last 14 days that is published, not saved and not their own. "Back to {name}".
- **`ResumeCard`:** "Pick Up Where You Left Off" on My Account under the greeting. An unfinished Add Your Business draft in this browser (local draft with a name in it) goes first, read on the client so the page stays server-rendered. Three rows at most. The card is hidden when there is nothing to pick up.

Out: a resume row on the public home (it stays cached for everyone), creator drafts, half-finished page edits.

## Tests

- `tests/resume-363.test.ts`: order of rows; saved and owned pages skipped; Shop and seller reads only with their flags; a failed read drops its row; empty gives nothing; the local draft counts only with a name.
