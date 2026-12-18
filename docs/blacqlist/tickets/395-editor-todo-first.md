# Ticket 395: Editor To Do First

**Phase:** V1.5 · **Priority:** P1 · **Status:** Planned
**Depends on:** none (runs alongside 396–399; shows 399's held items once that lands).
**Gates:** `FEATURE_EDIT_TODO_FIRST`, on in Preview, off in Production until the founder says. No migration.
**Decision record:** founder, 2026-12-18, editor and import workshop (`docs/blacqlist/product/editor-todo-full-fill-plan.md`).

## Problem

The edit page hides most fields behind a 7-tab strip that scrolls sideways (`components/listings/finish/EditTabs.tsx:58`, tabs in `lib/listings/editTabs.ts`). The founder, 2026-12-18: "I do not like that business owners have to scroll and click tabs to see all the information they should fill out. It feels too hidden and easy to miss."

## Scope

- In edit mode, `components/listings/PageFinishView.tsx` replaces `<EditTabs>` and the tab panels with one column. New mode (`/add-business/finish`) keeps its long scroll.
- Order:
  1. FillCard and StrengthMeter, as now.
  2. **Still to Fill · N**: the real editor cards for every missing item from `computePageChecklist` (`lib/ai/checklist.ts`), mapped through `FINISH_ITEMS` (`lib/listings/finishItems.ts`), in `SCROLL_ORDER`. Owners fill them in place.
  3. Plan-locked rows at the end of the To Do list, using `PlanLimitNote` (e.g. "Social Links · Comes with Starter"), plus items kept by 399.
  4. **Everything Else**: the other cards, grouped like today's tabs, as fold-open rows marked ✓ when complete. This includes cards with no checklist item (FAQ, partnerships, links, location, where-sold, deals, order-on, happening-now).
- A filled item moves to Everything Else after it saves, never while the owner is typing.
- `#anchor` links (dashboard home, Cue, emails, `?fill=1`) open the right row and scroll to the card through `goToSection` and the hash listener. `?tab=` opens its group.
- SaveBar, unsaved dots (per group) and PublishSection stay as they are.

## Tests

- To Do lists exactly the missing items.
- A saved item moves to Everything Else.
- Hash and `?tab=` links open the right card.
- With the flag off, the tabs render as today.
