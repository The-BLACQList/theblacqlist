# Ticket 399: Kept for After Upgrade

**Phase:** V1.5 · **Priority:** P1 · **Status:** Planned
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
