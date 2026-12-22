# Ticket 400: Save Sample Hours As They Are

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #629 `f0363162`
**Depends on:** 374 (sample hours).
**Gates:** none. No migration.
**Source:** the founder's Preview walk, 2026-12-18: "my hours are already there and saved, but there's nowhere I can save or confirm."

## Problem

- **What the owner sees:** a page with no saved hours starts with sample hours (ticket 374: weekdays 9 to 5, weekend closed), so the Hours card looks filled in.
- **Why it never saves:** the edit page's Save bar saves only cards that changed since they loaded. Sample hours that already match the owner's week never change.
  - The bar stays on "No changes to save".
  - Nothing saves, and the meter keeps Hours missing.
- **What's hidden:** the card's own Save button is hidden inside the editor.

## As Built

- **Save one card:** `ProfileSave.tsx` adds `saveOne(id)`. It saves one card whether or not it changed.
  - It shares a run with `saveAll`, so the bar shows Saving, Saved and errors the same way.
  - On success the card's snapshot updates.
- **`saveNow`:** `useSectionSave` returns `saveNow` inside the editor. Outside it, the card keeps its own Save button.
- **The Hours card while the hours are samples:**
  - A visible **Save These Hours** button.
  - The note reads "Not saved yet. These are sample hours. Change them to yours, or save them as they are."
  - Once saved, the page refreshes and both go away.
- **Unchanged:** editing the rows still lights the Save bar as before. No card starts out marked as changed, so the leave pop-up doesn't fire on pages without hours.
- **Tests:** `tests/hours-save-as-is-400.test.ts`.
