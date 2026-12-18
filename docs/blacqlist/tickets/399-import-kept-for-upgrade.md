# Ticket 399: Kept for After Upgrade

**Phase:** V1.5 · **Priority:** P1 · **Status:** Built, PR open
**Depends on:** 398.
**Gates:** `FEATURE_IMPORT_FULL_FILL`. **Migration**: new table, staging first, prod after merge, never `db push`.
**Decision record:** founder, 2026-12-18, editor and import workshop (`docs/blacqlist/product/editor-todo-full-fill-plan.md`).

## Problem

Today, finds over the plan's limits are greyed out and dropped (`components/listings/finish/SiteImport.tsx:548, :610`). The founder wants the import to show and upsell what the plan can't show.

## Scope

- **Table `import_held`:** id, listing_id, kind (`photo|social|faq|video|button|about_full`), payload jsonb, found_at. RLS limits it to the page owner.
- **Review sheet:** over-limit finds show locked with "Comes with Starter · We'll Keep It". That covers:
  - photos past `photoLimit`
  - socials on Free
  - FAQs on Free
  - extra buttons
  - the full About past 300 characters

  On save, these go to `import_held`.
- **Editor:** the To Do list (395) shows e.g. "7 Photos and 4 Socials Waiting · Upgrade to Starter", linking to `/dashboard/upgrade`.
  - After an upgrade, **Add What We Kept** adds them in one tap. Photos are re-fetched from the saved URLs through `importMySitePhotosAction`, and the server plan checks still apply.
  - Rows are deleted once added or dismissed.

## Tests

- Held when over the limit; nothing held when within it.
- One-tap add after a plan change.
- RLS.

## As Built (2026-12-18)

- **Migration** `supabase/migrations/20270113000000_import_held.sql`:
  - Table `import_held` (id, listing_id, kind, item_key, payload, found_at).
  - One row per (page, kind, key), so a second import updates rather than copies.
  - Owner-only RLS for select, insert and delete, with no update policy. Cascades from the listing.
  - Tested in `tests/migrations/import-held.test.ts`; all 7 pass on local Postgres 14.
- **Kinds kept:** `photo`, `social`, `faq` and `about_full`.
  - **Deviation:** videos and extra buttons aren't kept, because the import never locks them. The video import doesn't exist, and the main button is never plan-locked.
- **Kept only when there's something to upgrade to.** The upgrade target is the page's next plan (`upgradeTarget(tier, growthOpen)`), and it decides each kind:
  - Socials on Free.
  - Questions past the plan's room.
  - The whole About when Free's 300 characters cut it and the owner brings in the shortened one.
  - Photos past the room, capped at what the next plan adds (e.g. 7 on Free → Starter) and at 24.
- **Review sheet:**
  - Locked rows say "… We’ll keep it for after you upgrade."
  - The photo hint says the rest are kept.
  - On save, `holdImportFindsAction` stores them; a failure only skips the keeping. The done screen says what was kept.
- **Editor card** `KeptFromSite`, under the strength meter in edit mode:
  - While waiting, it shows e.g. "7 Photos and 2 Social Links Waiting" with **Upgrade to Starter**.
  - Once the plan has room, it shows **Add What We Kept**. That adds the kept items through the cards' own actions, so the server plan checks still apply, then deletes them.
  - Items the owner added another way (or an About they rewrote) are dropped instead of re-added.
  - **Don’t Keep These** clears everything after an in-page confirm.
  - Note: 395 Section Tiles will move this card into its sections.
- **Before the migration lands:** the loader reads errors as nothing kept, so the merge and migration can happen in either order.
- **Tests:** `tests/import-kept-399.test.ts`
  - Kept over the limit, nothing kept within it.
  - One-tap add after a plan change, and a partial add when the new plan has less room.
  - Stale drops.
  - Input checks.
  - Wiring guards.
