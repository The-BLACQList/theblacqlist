# Ticket 319: Collective Strands and Sky

**Status:** Draft PR #467. Merges only with the founder's OK. OK by Sun 6 Dec → merge before D0 (Tue 8 Dec). Later → merge after the D0 watch.

## Why

On 2026-12-05 the founder asked for better visual quality in the Collective, especially the strands. Every strand was a flat 1.5px line at low brightness. Bloom (desktop only) never caught lines that dim, so the strands read as thin wire, and phones got no glow at all.

- **Blender:** asked about, then dropped ("nvm"). Blender can't draw live data strands, so this is shaders in the live scene.
- **Looks built and compared on a Preview switch:** B Current, C Fibre, D Ribbon, with Today kept as the baseline.
- **C Fibre dropped** the same day (founder: "I already don't like fibre").
- **Founder pick, 2026-12-05: "Current."** B Current is now the only look, everywhere, prod included. Today, D Ribbon and the switch are gone.
- **Same message:** "the randomized, gentle/subtle node connection animations in the star field background similar to the coming soon page are missing. I do want this back." That network had only ever been on `/coming-soon` and the old flat map, never in the tower. It is now in the tower's sky (below).

## The Strands: B Current

A thin bright centre with a tight glow built into the strand (so phones get it too), and soft light drifting along it the way the money goes: shoppers to business, buyer to seller.

Rules kept:

- **No haze** (founder 2026-11-21). The glow stays inside each strand. Fog fades a strand out instead of tinting it toward the background.
- **No hint of amounts** (ticket 250). Same width, speed and spacing on every strand.
- **Colour modes keep their meaning.** Strands still run from the crowd colour to the business colour, and the brightness for picked, you, dimmed and supply lines is unchanged.
- **Reduced motion is a still frame.** The strands run on the glass clock, which only moves while the motion is on.
- **The curves don't move.** The strands draw the same curves the map already used.
- **Old links still work.** A `?strands=` link from the Preview opens the map as normal; the value is ignored.

## The Star Network

Modelled on `/coming-soon` (`app/coming-soon/node-network-background.tsx`), but placed on the 3D star shell so it turns with the stars instead of sitting flat on the screen. Sizes, speeds and brightness are coming-soon's, turned from pixels into angles at the desktop camera, so it reads the same on screen.

| Part | What it does |
| --- | --- |
| Nodes | 230 gold (#C4A065) points spread over the sky, about 30 on a desktop screen and 15 on a phone. 1–2.5px radius, 25–60% bright, as on coming-soon. Each drifts slowly round its home (2° at most, one sway every 40–90s). |
| Lines | Two nodes closer than 10° (coming-soon's 140px) are joined by a 1px line that brightens as they near, never past coming-soon's 22%. Lines fade in and out as the nodes drift. |
| Pulse | Every 5–9 seconds a node on screen flares, a faint ring opens from it over 0.6s, and three light dots (#EAD3A0) run to its nearest nodes. |

- **Decoration only.** It is seeded and never reads data, so it says nothing about any business, shopper or amount.
- **Not interactive.** No cursor reach and no click ripple: a click on the map picks a business, and clicks pass straight through the network.
- **Never fuzzy.** Every part adds light, ignores the fog (it's the far sky, like the stars) and stays under the desktop bloom threshold.
- **Reduced motion is a still frame.** It runs on the same glass clock as the strands, and pulses play only while the motion is on.
- **Cheap.** Three draws, buffers made once and written in place, nothing built per frame, and no work when the clock hasn't moved.

## What Changed

- `components/flow-map/silo/strand-geometry.ts` (new): the strand maths as plain arrays: segments with position along the strand, colours, per-strand seeds.
- `components/flow-map/silo/strands.ts` (new): the Current shaders and `StrandSet`, one object per strand set (link, supply, trail, pending, draw), with reveal (arrivals grow in) and fade.
- `components/flow-map/silo/sky-network.ts` (new): the network maths: nodes, drift, which pairs can join, line strength, the pulse schedule, ring, flare and light dots, and the colour match to coming-soon's canvas.
- `components/flow-map/silo/sky-network-view.ts` (new): draws the network: nodes and light dots, lines, ring.
- `components/flow-map/silo/SiloScene.tsx`: Links, PendingLinks, Arrivals, YourLineDraw, SupplyLinks and TrailPath draw through `StrandSet`; `Sky` adds the network.
- No change to the flow-map page, `SiloExperience.tsx` or `silo.css` (the Preview switch and its pill were removed before merge).

## Checks

- `tests/collective-strands.test.ts` (new): segment counts, position along the strand runs 0 to 1 and adds up to the curve length, colour runs start to end, one seed per strand.
- `tests/collective-sky-network.test.ts` (new): same seed gives the same nodes; nodes stay on the shell and inside their drift; drift is slow; no line past 10° or brighter than 22%; every pair that can ever join is listed once; pulses 5–9s apart and none in the first few seconds; the pulse node is on screen when one is; the ring fades and ends; dots ease in, land and fade; dots go to the nearest nodes; every part stays under the bloom threshold.
- `npx tsc --noEmit`, eslint on the changed files, `npx vitest run` (346 files, 6,838 tests pass).
- Local, demo tower, headless Chrome on Metal: desktop 1440×900 and phone 390×844, at rest, an arrival, Follow a Dollar and Whole Tower. Strands match the Current the founder picked; the network shows faintly in the sky in every view. No console errors.
- The network alone (local check, rest of the scene hidden, pulses sped up for the check only): nodes, lines, ring and light dots all draw, and the ring is centred on its node.
- Speed: phone 60 fps, 59 with the CPU slowed 4×. Desktop 38 fps in headless at 2× pixel density with bloom, the same as before.
- Reduced motion: two frames 1.5s apart are identical.
- `e2e/collective-navigation.spec.ts` against the local server: 10 pass, 13 fail. The same 13 fail on untouched main (1e4062f), so this branch didn't cause them. The spec was last changed 2026-11-06, before phone full-screen (268–270) and demo arrivals (247), and CI doesn't run it.

## Left As Is

- The pending dashed line (a signed-in member's receipt waiting for approval) can't be shown in demo. It uses the same shader with dashes; ticket 320 checks it with a real receipt on staging.
- A real iPhone check is the founder's.
- Pulses on the tower, bloom, tone mapping and the home close-up are unchanged.
- Connection lines for spenders and owners: ticket 320.
