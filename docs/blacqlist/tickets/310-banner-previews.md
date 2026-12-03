# Ticket 310: Banner Guide and Previews

**Status:** Merged #457 (`c630678`) 2026-12-03, founder "merge #457, #458 and #459". Prod deploy success; `/api/health` 200 and `/api/health/flows` 5/5. Code only, no migration.

## Why

Owners crop one 2:1 banner, but The BLACQList shows it in many shapes, each trimmed by `object-cover`:

| Where | Shape (width / height) | How it trims |
| --- | --- | --- |
| Page on a computer (`TemplateHero`) | about 2.6:1 | centred, top and bottom |
| Page on a phone | about 1:1 | centred across; the full page sets it 45% down and its name panel covers the bottom ~35% (`chapters.css`) |
| Discover, Search and home cards (`EntityCard`) | 3:2 | centred, left and right |
| Share card photo slot (`lib/share/listingCard.tsx`) | about 0.83:1 | centred, left and right |

The crop dialog only marked the phone's slice (two dashed lines) and previewed a computer and a phone. A banner that looked fine there could lose a face on a Discover card or a share card. The part every place shows is x 30–70%, y 20–60% of the banner.

Founder approved 2026-12-03.

## What Changed

| Where | Change |
| --- | --- |
| `lib/media/banner.ts` | `BANNER_SAFE_ZONE` (x 0.3–0.7, y 0.2–0.6); `BANNER_PREVIEWS` (Your Page (Computer) 2.6, Your Page (Phone) 1 at 45% down, Discover Card 1.5, Share Card 0.83); `bannerShownPart(ratio, anchorY)` gives the part of a 2:1 banner a shape shows; `visibleArea` takes an optional `anchorY`; `BANNER_SIZE_GUIDE` ("Best size 2400 × 1200 (at least 1920 × 960)."). Header comment fixed: cards are 3:2 (map card 4:3), the share slot is ~0.83:1. `SCREEN_RATIOS.phone` 0.95 → 1. |
| `components/dashboard/BannerEditor.tsx` | Crop dialog: a dashed safe-zone box labelled "Keep Faces and Key Details Here" replaces the phone lines; four previews from the same crop, one row of equal height (the computer frame takes its own row on a phone); tip "No text or logos on the banner. They get cut off on phones." Keyboard, zoom, quality badge and labels unchanged. |
| `components/dashboard/BannerEditor.tsx` (panel) | "The big photo across the top of your page. Best size 2400 × 1200 (at least 1920 × 960). A landscape photo with the main subject in the middle." |
| `lib/ai/checklist.ts` | Banner hint matches: best 2400 × 1200, at least 1920 × 960px, main subject in the middle. |

**Tests:** `tests/banner.test.ts` (+8 tests): `bannerShownPart` per shape, `visibleArea` anchor, the four previews and their shapes, every preview shows the whole safe zone, the safe zone clears the phone name panel, the size guide, and the dialog wiring (box label, previews from one crop, the tip). Also run: `page-checklist`, `full-paid-pages` (61/61). `tsc` and eslint clean.

## Left As Is

- The phone preview is a plain square; it doesn't draw the full page's name panel over the bottom. The safe zone already stops above it.
- `SiteImport` keeps `BANNER_SIZE_TIP` ("A wide photo, at least 1920 × 960 pixels") in its blurry-photo warning; the sentence still reads right.
- The map card (4:3) isn't previewed: it sits between the Discover card and the page and shows the safe zone.
