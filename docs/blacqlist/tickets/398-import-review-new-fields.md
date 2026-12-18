# Ticket 398: Import Review Rows and Saves for the New Fields

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #627 `facf3855`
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

## As Built

- **Rows.** `lib/import/fillRows.ts` adds the fill's rows after the tagged ones (`fullImportRows`). The fill's hours and About are used only where the site tagged none, and a drafted About says so.
  - Rows: Logo, Tagline, Main Button, Founded, Price Range, each Service, each Question, Search Title, Search Description.
  - Founded and Price Range are left out on creator pages.
  - Anything the page already says is not offered again (service names and questions match without regard to case).
- **Kinds.** `ImportRow.kind` says how a row saves:
  - `content` rows go together to `updateListingContentAction`.
  - The button goes to `updateCtaAction` (`updateCta.ts`, not `updateButtons.ts`: the main button is the CTA).
  - Each service goes to `addServiceAction`, and each question to `addListingFaqAction` (which still runs the plan check).
  - One failing doesn't stop the rest; the first error shows on the done screen.
- **Questions past the plan.** Locked rows: "Questions come with Starter." on Free, "Your plan’s questions are full." when the room is used. Ticket 399 keeps them for after an upgrade.
- **Logo.** `importMySitePhotosAction` takes `logoUrl`.
  - It stores the logo with role `logo` and no media row, so it never counts against the plan's photos.
  - It sets `logo_path` only while the page has none (`.is('logo_path', null)`), and a logo never becomes the cover.
  - The sheet sends it with the last photo batch, or alone. It needs the same rights tick as photos, and isn't offered again as a photo.
- **Meter.** `lib/import/importMeter.ts` scores the would-be page with `computePageChecklist` (the edit page passes its own arguments). The header reads "Takes Your Page from X% to Y%" when the picks raise it.
- **Refresh.** The Facts, Main Button, Photos, Services and Questions cards remount after an import, as Basics and About already did. A drafted tagline or search line shows at once.
- **Events: deviation from the scope above.** `site_import_succeeded` fires when the site is read, before anything is picked, so it now carries what was *found*: `found_services`, `found_faqs`, `found_fields`, `found_ai`.
  - What was *saved* goes on a new client event, `site_import_saved`: `fields`, `services`, `faqs`, `photos`, `logo`, `button`, plus the meter `before` and `after`.
  - Counts only, no URL or text, and sent only with the flag on.
- **Flag off.** The sheet is unchanged: tagged rows only, no meter, no new event.
- **Tests.** `tests/import-review-rows-398.test.ts`.
