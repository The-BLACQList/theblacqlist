# Ticket 298: See Your Line

**Status:** Merged #438 (`835a100`) 2026-11-30 on the founder's OK. Code only, no migration. Checked on the Preview before the merge, signed in as the test shopper.

## Why

On the iPhone receipt test (2026-11-30) the founder sent a receipt and couldn't find their own line on The Collective:

- The receipt pages linked to the plain `/flow-map`, which opens on whichever view the reader last chose. With the Demo view saved, the reader's own line isn't drawn at all.
- Nothing pointed at the reader's business, and nothing moved when the line appeared.

The founder approved the fix on 2026-11-30 ("yes build 298"). The same day they ruled that shoppers stay one group: no "find yourself" dot (no ticket 299), and the share flow keeps no "verified" stamp (ticket 288 stands, no ticket 300).

## What Changed

| Where | Change |
| --- | --- |
| `lib/spend/your-line.ts` | New pure helpers: `parseYouParam` (`?you=1` or `?you=<listing id>`), `yourLineHref`, `pickYourLine` (the named business only if it is the reader's, then a counted line, then one in review) and `yourLineDrawAt` (the draw-in timing). |
| `app/(public)/flow-map/page.tsx` | Reads `?you=<listing id>` as well as `?you=1`. Either one opens on Live, whatever view was saved. |
| `components/flow-map/silo/SiloExperience.tsx` | Focuses the business the link names, when it is the reader's own. On a phone it still opens full screen. |
| `components/flow-map/silo/SiloScene.tsx` | New `YourLineDraw`: after a short pause for the camera, a bright head runs once from the Shoppers floor to the business, holds, then fades into the resting line (dashed gold in review, solid once counted). It doesn't play with reduced motion or in Demo. |
| Counted page (`/account/receipts/[id]/counted`) | "See It on the Map" becomes **See Your Line**, linked to `?you=<listing id>`. |
| Share page (`/account/receipts/[id]/share`) | New **See Your Line** link beside Not Now, shown only when the receipt is on The Collective. |

**Privacy is unchanged.** Only the reader's own page marks a business as theirs (`isYou`, `youPending`), so a link naming someone else's business opens on the reader's own line, or plainly on Live when they have none. The listing id in the link is a public listing. No shopper is ever drawn as a dot.

**Tests:**
- `tests/your-line-298.test.ts` has 12 tests: the param, the link, never opening on someone else's business, and the draw-in only ever growing.
- `tests/counted-receipt.test.ts` and `tests/flow-map-page.test.ts` are updated for the new link and param.

## Left As Is

- **The "Your Receipt Is Counted" email** still says "See It on the Map" and links to the counted page, which now has See Your Line. The emails were approved as they are (2026-11-29).
- **Owners** got no draw-in on their own business page here. Ticket 320 adds it: a dashed line while a receipt waits for them, solid after Approve, from the review page's See the Connection.
