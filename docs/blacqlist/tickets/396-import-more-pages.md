# Ticket 396: Import Reads More Pages

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #624 `2f31ee12` 2026-12-18
**Depends on:** 390–392.
**Gates:** `FEATURE_IMPORT_FULL_FILL`, on in Preview, off in Production until the founder says. No migration.
**Decision record:** founder, 2026-12-18, editor and import workshop (`docs/blacqlist/product/editor-todo-full-fill-plan.md`).

## Problem

The import reads only the URL the owner pastes (`lib/import/siteImportCore.ts:108-156`). Most small sites keep services, menus, hours and FAQs on other pages.

## Scope

- After the home page, follow up to 4 same-host links. Prefer nav and footer links whose path or text matches about, services, menu, pricing, contact, hours, faq or book.
- Check robots.txt for each path. Keep the `lib/import/safe-fetch.ts` limits on each fetch (2 MB, 8 s). Fetch in parallel within a ~20 s total budget. The existing rate limits count one read per import.
- Run `readSite()` on each page and merge: home-page fields win, photos are de-duplicated (cap raised to 36), and the combined `siteText` (~12k characters) is labelled by page.

## Tests

- Link picking, the per-page robots check, the time budget, merge precedence.
