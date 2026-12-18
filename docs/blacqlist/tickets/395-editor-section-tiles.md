# Ticket 395: Editor Section Tiles

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #636 (5b3b6a24), flag off in prod
**Depends on:** none. It runs alongside 396–399 and shows 399's held items once that lands.
**Gates:** `FEATURE_EDIT_SECTION_TILES` (it replaces `FEATURE_EDIT_TODO_FIRST`, which was never in code or env). On in Preview, off in Production until the founder says. No migration.
**Decision record:**
- Founder, 2026-12-18, editor and import workshop (`docs/blacqlist/product/editor-todo-full-fill-plan.md`).
- Founder, 2026-12-18, editor sections workshop (https://claude.ai/artifact/1TnqiHH8a3pYv7wjCdJhut). Four layouts were compared, and the founder picked **B. Section Tiles**:
  - A: To Do First (this ticket's first plan)
  - B: Section Tiles
  - C: Section Map
  - D: Edit on the Page

## Problem

The edit page hides most fields behind a 7-tab strip that scrolls sideways (`components/listings/finish/EditTabs.tsx`, tabs in `lib/listings/editTabs.ts`). The founder said:

- "I do not like that business owners have to scroll and click tabs to see all the information they should fill out. It feels too hidden and easy to miss."
- "Sections like contact & buttons, photos & videos, where to find, etc. get lost."

The first plan, To Do First, still folded every filled section out of sight. Section Tiles keeps every section in view, along with its state.

## Scope

Edit mode only. A new page (`/add-business/finish`) keeps its long scroll.

1. **Top of page:**
   - FillCard and StrengthMeter stay as they are now.
   - New **Next Up** button, for example "Next Up: Add Your Hours →". It opens the first section, in `EDIT_TABS` order, that has a missing checklist item and scrolls to that card. It is hidden when nothing is missing.
2. **Overview:** in `components/listings/PageFinishView.tsx`, one tile per `EDIT_TABS` group replaces `<EditTabs>`.
   - **Order:** the same as `EDIT_TABS`. Cards come from `TAB_SECTIONS`.
   - **Hidden tiles:** a group with no cards on this page type is hidden, as an empty tab is today.
   - **Status:**
     - "✓ Done", or "N to Fill".
     - N counts the missing `computePageChecklist` items (`lib/ai/checklist.ts`) mapped to anchors through `FINISH_ITEMS` (`lib/listings/finishItems.ts`) and then to groups through `tabForAnchor`.
     - A group with no checklist items shows no status, only its peek.
   - **Peek:**

     | Group | Peek |
     |---|---|
     | Basics | Name and tagline |
     | Contact & Buttons | Phone and main button label |
     | Photos & Video | Up to 3 thumbnails and the photo count |
     | Services | Count |
     | Where to Find Us | Address or city |
     | Social & Links | Count |
     | More | FAQ count |

     Hours lives in Contact & Buttons and shows today's hours when set.
   - **Layout:** 2 columns on a phone, 4 on desktop. The whole tile is the tap target, at least 44px tall.
   - **Unsaved changes:** a tile shows an unsaved dot when one of its cards has unsaved changes.
   - **Plan-locked rows:**
     - Plan-locked rows (`PlanLimitNote`) and items kept by 399 live inside their section.
     - The section's tile adds "Comes with {plan}".
3. **Section view:**
   - **What shows:** tapping a tile shows only that group's cards. These are the same card components, nothing rebuilt.
   - **Navigation bar:**
     - "← All Sections" on the left.
     - "Next: {label} →" on the right, skipping hidden groups.
     - The bar sits at the top, and again at the end of the section.
   - **URL:** `?section=<id>`, so the browser's back button returns to the overview.
   - **Old links:** `?tab=<id>` is accepted as an alias.
4. **Links keep working:**
   - `#anchor` links (dashboard home, Cue, emails, `?fill=1`) open the right section and scroll to the card through `tabForAnchor`, `goToSection` and the hash listener.
   - A failed save opens the section it belongs to, as it opens the tab today.
5. **Saving:**
   - SaveBar and PublishSection stay as they are.
   - Leaving a section with unsaved changes works the way switching tabs does today.
6. **Copy:** Title Case on headings, tiles and buttons. Never a bare "BLACQList".

## Tests

- **Tiles:**
  - Tile status matches the checklist (N to Fill, Done, none).
  - Each group's peek renders, and is empty when nothing is set.
  - Hidden groups have no tile and Next skips them.
- **Navigation:**
  - Next Up opens the first section with something missing.
  - `?section=`, `?tab=` and `#anchor` open the right section and card.
  - Next and Back follow the `EDIT_TABS` order.
- **Flag and copy:**
  - With the flag off, the tabs render as they do today.
  - The Title Case guard stays green.

## Size

About 3 days, according to the workshop estimate.

## As Built (2026-12-18)

- **Code:**
  - `lib/listings/sectionTiles.ts` (pure): `tileStatus`, `nextUp`, `initialSection`, `nextSection`, `tilePeek`, `todayHours` and `comesWith`.
  - `components/listings/finish/SectionTiles.tsx`: the overview, the section bar, the heading and Next Up.
  - `PageFinishView` picks tiles or tabs with `sectionTiles`. The edit page passes the flag and `initialSection(section, tab)`.
- **Flag:** `FEATURE_EDIT_SECTION_TILES` (`editSectionTiles`). It isn't closed by default, so it's on in Preview and off in Production.
- **History:**
  - Opening a section from the tiles pushes `?section=<id>`, so Back returns to the tiles.
  - Next moves to the following section and replaces the entry. All Sections goes back when the page pushed the entry, and replaces it otherwise.
- **Focus:**
  - Opening a section focuses its heading.
  - Returning to the tiles focuses the tile you came from.
- **Today's hours:** read only once the page is up in the browser, so the server's day can't cause a hydration mismatch.
- **Deviation:** the Kept from Your Site card (399) stays above the tiles as one card with one Add What We Kept button, rather than splitting into sections. The tiles where kept finds wait show "Comes with {plan}".
- **Tests:** `tests/editor-section-tiles-395.test.ts`. The edit-tabs tests are unchanged and still pass with the flag off.
