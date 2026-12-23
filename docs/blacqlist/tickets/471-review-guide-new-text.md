# 471: The reviews guide gets the founder's new text

**Founder, 23 Dec 2026:** new text for the guide at `/guides/reviews-that-do-real-work`. Picks:
- Title "How to Write a Review That Helps Someone Decide" ("Actually" workshopped out).
- Same web address.
- Teach the page to show bold, italics, bullet lists and two-line quotes as written.

## What changed

- **Editorial bodies** (guides, collections, BLACQLight stories) now show:
  - `**bold**` and `*italic*`, including a link inside bold;
  - bullet lists, where every line of a paragraph starts with `- `;
  - quotes over more than one line, such as a star rating on one line and the words on the next.
  - Link safety is unchanged. Bodies without these marks render as before.
- **`scripts/seed-editorial-launch.ts`:** the guide's copy is the founder's text word for word.
  - Section headings stay as typed.
  - The subtitle is the italic opening line. Description is cleared so that line isn't shown twice.
  - The button links to `/discover`.
  - The `---` before the sign-off is dropped.
- **The data:** staging and prod are updated for this guide only: the `guides` row plus its `guide_sections`. Never the whole seed. Prod waits until the code is live. A rollback JSON is saved first.

## Checks

- Tests: `editorial-rich-text-471` (13) and `editorial-blacqlight`.
- Preview walk at 390 and 1440 wide. The "Start Here" guide and the founder letter look unchanged.
