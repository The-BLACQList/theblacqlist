# Ticket 398: Import Review Rows and Saves for the New Fields

**Phase:** V1.5 · **Priority:** P1 · **Status:** Planned
**Depends on:** 397.
**Gates:** `FEATURE_IMPORT_FULL_FILL`. No migration.
**Decision record:** founder, 2026-12-18, editor and import workshop (`docs/blacqlist/product/editor-todo-full-fill-plan.md`).

## Scope

- `importRows` (`lib/import/ownerImport.ts`) adds rows for:
  - Services and FAQs (each picked one by one)
  - Tagline, Main Button, Founded, Price Range
  - Search Title, Search Description
  - **Logo**: `suggestedLogo` saves to `logo_path`, the way `lib/import/siteDraft.ts:193` does; today it lands in the gallery.
- Saves reuse existing actions:
  - `lib/actions/dashboard/addService.ts` (services)
  - `addListingFaq.ts` (FAQs)
  - `updateButtons.ts` (main button)
  - `updateListingContentAction` (tagline, founded year, price range, search fields)
- The sheet header shows "Takes Your Page from 40% to 92%", computed with `computePageChecklist` on the would-be page.
- `site_import_succeeded` adds counts of the saved field kinds. Still no URL.

## Tests

- Rows per field, each save path, the percent preview, the plan-trimmed About.
