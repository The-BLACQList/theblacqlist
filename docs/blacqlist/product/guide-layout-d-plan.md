# The BLACQList: Guide Layout D (Magazine-Led Blend)

**Status:** Planned 2026-12-23. Docs only; nothing built yet.
**Source:** `main` at fee84b77, read-only, plus the live guide at `/guides/reviews-that-do-real-work` (471, #716).
**Goal:** Guides and BLACQLight stories read like a magazine (a photo cover, photo breaks, one pull quote) and still teach like a field guide (takeaways, jump links, a marked-up review form, a vague-vs-specific pair). The reviews guide goes first.
**Flag:** none. The new blocks show only where a body uses them, so other guides keep their look. The Long-Read Body size and the end button fix apply to every guide and story.
**Tickets:** 477–481.

---

## Founder Picks (2026-12-23)

Board: https://claude.ai/artifact/Rjv2Ah2WYXsRHqngSGyPwB (v3.1). **Build from D, Magazine-Led Blend.** The founder's direction: "lean more magazine than field guide … don't want to lose the helpfulness of the field guide".

| # | Area | Pick |
|---|---|---|
| 1 | Layout | **D, Magazine-Led Blend.** |
| 2 | Cover | The notebook and laptop photo. |
| 3 | Body text | 18px for long reads: the **Long-Read Body** (below). |
| 4 | Sign-off | "Find and Be Found." |
| 5 | Draft copy | OK as drawn: takeaways, jump labels, captions and form notes. The founder tweaks them on Preview. |
| 6 | "Update your review." | For now the guide says: "Soon you'll be able to add an update under your review. You won't have to erase your original experience or change your rating." Then build **Add an Update** (478) and swap the line (481). |
| 7 | Add an Update rules | One update per review. Moderated like a review. The owner gets an email when it posts and can reply. The original text and stars never change. |
| 8 | Side fixes | All three ticketed: review dates (479), review card tidy (480), the live guide's end button (fixed in 477). |

**Checks before the picks:** Creative (11 must-fixes on v2, 7 on v3) and Brand Studio (3 Blocks, 12 Fixes) are all folded into v3.1.

---

## Long-Read Body

A type token for guides and BLACQLight stories only. Brand Studio's recommendation (audit F5), confirmed by Creative.

| Width | Font | Size / line-height |
|---|---|---|
| 1024px and wider | Inter 400 | 18px / 1.6 |
| Below 1024px | Inter 400 | 16px / 1.6 |

- The column stays at about 680px, so lines stay about 70 characters.
- Every other page keeps the kit body, 16/1.5.

---

## The Kit Rules This Build Holds

- **Colours:**
  - gold `#C4A065` only on `#08080A`;
  - on white, accents are amber `#8F6600`.
- **Type:**
  - Jost 400/500 and Inter 400/600, nothing above 600;
  - eyebrows Inter 600 at 13px;
  - captions at least 14px.
- **Never:** italics or opacity for meaning.
- **Buttons and links:**
  - the main button is a gold fill with `#08080A` text, rounded-full, with a Lucide arrow-right;
  - links get 44px targets.
- **Stars:** SVG, with outlined empty stars and an aria label.
- **Photos:**
  - every photo has alt text, or `alt=""` with a caption when it is decoration;
  - captions stay general, so a stock person never reads as a named business's staff (Canva restriction 2).

---

## Build Order

| PR | Tickets | Size | Ships |
|---|---|---|---|
| B | 479 + 480 | Small | Founder OK on the PR, then merge. Prod date repair only on a separate OK. |
| A | 477 | Large | Preview walk, then founder OK, then merge. The reviews guide's prod data waits for a separate OK. |
| C | 478, then 481 | Medium | Migration on staging first, then a staging walk, then founder OK. The prod migration waits for a separate OK. |

Each code PR runs vitest, `tsc --noEmit --incremental false` and eslint on the files it changes, plus a Preview walk at 390 and 1440 wide. The walk checks that the "Start Here" guide and the founder letter still look right.

---

## Images

Every photo picked for D is already in `public/images/editorial/` and cleared under Canva Pro (see `docs/blacqlist/design/editorial-image-licenses.md`, "The 2026-12-23 guide placements"). No new stock is needed. The nappy.co links on the board are for later guides only.

| Slot | File | Caption |
|---|---|---|
| Cover | `notebook-and-laptop.webp` | none |
| Break 1 | `braiding-chair.webp` | general, as drawn |
| Break 2 | `zinga-interior-design.webp` | general, as drawn |
| Break 3 | `leather-and-denim.webp` | general, as drawn |
| Under the five-business list | `afrofuturist-bookshop.webp` | none |
| Review form, marked with 3 notes | new product crop from staging | "Sample page, made-up data." |
| Owner reply | new product crop from staging | "Sample page, made-up data." |
| End band | new crop of the Discover search bar | none. A link with `aria-hidden`, beside the real button |

The product crops are first-party screenshots of staging sample data. They get re-shot at build time, saved as WebP in `public/images/editorial/`, and named to pass `EDITORIAL_PATH`.
