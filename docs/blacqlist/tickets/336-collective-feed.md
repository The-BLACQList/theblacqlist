# Ticket 336: The Collective's Latest Feed

**Status:** Merged #485 `7ca5ae04` 2026-12-08 (founder "merge both", in the freeze). Code only, no migration.

## Why

The founder on 8 Dec (D0): "on the collective, the report a problem button covers the receipt live feed and we don't want this. I also want the receipt live feed a bit bigger to show more than 2 updates at a time." A first pass moved the pill to the top of the scene; the founder: "I don't want report a problem at the top either."

Before this ticket, the feed listed 3 receipts (2 in Demo). It lost its third row below 905px tall and disappeared below 820px (725px below 1280 wide). The signed-in Report pill sat on top of it in the bottom-left corner.

## What Changes

| Where | Change |
|---|---|
| `lib/spend/collective-demo.ts` | `TICKER_ROWS = 5`, shared by the page query, Demo and the panel. |
| `app/(public)/flow-map/page.tsx`, `SiloExperience.tsx`, `SiloPanels.tsx` | The Latest feed lists up to 5 receipts in Live and Demo. Each row is one line and ends in "…" if it is too long. |
| `components/flow-map/silo/silo.css` | On a computer the feed takes the rest of the left column (`minmax(0, 1fr)`) and drops rows from the bottom only when it runs out of room (container size queries), instead of hiding whole. Rows fade 1 → .56. Up to 905px tall the totals share one row (as below 1280). Up to 840px tall the color key moves into More (was 740px, and 645px below 1280), so the feed keeps at least 3 rows. From 760 to 959 wide the feed ends above the dock, which reaches over the column there. |
| `components/feedback/ReportProblemButton.tsx`, `app/globals.css` | On The Collective's computer layout the pill hides (`.report-on-collective`). Phones keep it above the card sheet as before. |
| `lib/feedback/reportBridge.ts` (new) | The pill registers its opener while mounted (signed in, not a hidden route). Another control can open the same dialog, and focus returns to that control on close. |
| `SiloExperience.tsx` | More gets a **Feedback** group with **Report a Problem** when the opener is there (computer only; hidden on the phone layout). It closes More and opens the dialog. |
| `tests/collective-feed-336.test.ts` (new), `tests/problem-reports.test.ts` | Contracts for the above; the hidden-route check follows the new early return. |
| `docs/blacqlist/tickets/335-map-ask-cue.md` + index | Status: Merged #484 `8000e1cd` (standing order: fold into the next real PR). |

## Checks

- `npx tsc --noEmit`, eslint on the changed files, Vitest (new test + collective-demo, flow-map-page, flow-map-row-cap, problem-reports, business-levels: 164 pass).
- Local dev against staging, Playwright, feed rows shown / 5, none cut off, none under the dock:
  - 1920×1080, 1440×900, 1440×840, 1440×790, 1280×800, 1280×720, 1024×768, 960×800, 800×1000, 768×1024: 5.
  - 1512×860: 4. 1440×841: 3. 1024×650: 2. 800×700: 1.
  - Phone 390×844 and sideways 844×390: unchanged.
- Signed in as the e2e owner at 1440×900: no pill on the scene; More → Report a Problem opens the dialog with focus inside, More closes, Esc returns focus to More. At 390×844 the pill shows as before.

## Left As Is

- The phone layout: the feed stays one line under the totals, and the pill rides above the card sheet.
- Very short computer windows (under about 700px) still show 1–2 rows; the column has nothing else left to shed.
