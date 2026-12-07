# Ticket 329: Collective Spotlight

**Status:** Merged #477 `4f45f14e` 2026-12-06 (founder: "merge now"). Prod `dpl_J7iC48d1q62SAgWzTd8L1oF11XDP` Ready. Code only, no migration.

## Why

On 2026-12-06 the founder asked: "On The Collective, I should be able to select & deselect a business/entity and see all of the connections for that entity lit up and the others dimmed."

Before this, a pick barely stood out. Its own line went from 0.2 to 0.95 and its direct supply lines lit, but every other line and dot stayed as it was. Tapping the same dot again only re-centred the camera.

**Founder picks (2026-12-06):**

- **Tap again to deselect.** A second tap on the picked dot lets it go. Empty space, the card's X and Esc still deselect too.
- **The whole chain.** Everyone buying from the pick, all the way up the floors, and everyone it buys from, all the way down. Never sideways: a supplier's other buyers are not on a shop's chain.

## What Changed

| Where | Change |
|---|---|
| `lib/spend/silo-spotlight.ts` (new) | `spotlightFor(pick, supply)` walks buyers up and sellers down; `isChainLink` says whether a supply line is on the chain. Null when nothing is picked. |
| `SiloScene.tsx` `Links` | With a pick: the pick 0.95, the rest of its chain 0.6, every other line 0.05 (the reader's own lines too). No pick: unchanged. |
| `SiloScene.tsx` `SupplyLinks` | Chain lines 0.8, others 0.02. No pick: unchanged (a direct pick still lit its own lines before). |
| `SiloScene.tsx` `PendingLinks` | A dashed line off the chain drops to 0.15. |
| `SiloScene.tsx` `Pulses` | Only lines on the chain pulse. |
| `SiloScene.tsx` `Nodes` | Dots off the chain take the filtered-out look (faded toward the background, 0.8 size). |
| `SiloScene.tsx` `Tags` | With a pick, name labels go only to businesses on its chain, so dimmed dots carry no bright label. |
| `SiloScene.tsx` tap handler | Tapping the picked dot again calls `onSelect(null)`. |
| Follow a Dollar | Unchanged: while a trail runs, it keeps its own dimming and there is no spotlight. |

Live has no business-to-business lines, so a Live pick lights only its own shopper line and dims the rest. Demo lights the whole made-up chain.

Rules kept: no amounts on lines, shoppers stay one group, dimming only lowers values (nothing new blooms), reduced motion is still.

## Checks

- `tests/collective-spotlight-329.test.ts`: no pick is null; Live is just the business; a shop lights down to growers; a grower lights everything above; no sideways; loops end; every lit demo line has both ends lit.
- `tests/connection-lines-320.test.ts`: the reader's-own-line check reads the wrapped line.
- Preview: Demo and Live picks on desktop and phone, tap again, empty space, Esc, Follow a Dollar.

## Left As Is

- No chain count on the card.
- No business-to-business lines in Live (no real data yet).
- No shareable link for a spotlight.
