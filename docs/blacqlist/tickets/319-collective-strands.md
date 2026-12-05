# Ticket 319: Collective Strands

**Status:** Draft PR, workshop stage. The Preview has a switch to compare looks. Founder picks one; then the switch, Today's path and the look not picked come out, and that PR merges only with the founder's OK. Picked by Sun 6 Dec → merge before D0 (Tue 8 Dec). Later → merge after D0.

## Why

On 2026-12-05 the founder asked for better visual quality in the Collective, especially the strands. Today every strand is a flat 1.5px line at low brightness. Bloom (desktop only) never catches lines that dim, so the strands read as thin wire, and phones get no glow at all.

- **Blender:** asked about, then dropped ("nvm"). Blender can't draw live data strands, so this is shaders in the live scene.
- **Looks picked to build:** B Current, C Fibre, D Ribbon, with Today kept as the baseline.
- **C Fibre dropped** the same day (founder: "I already don't like fibre"). Its code is gone; an old `?strands=fibre` link opens the default.

## The Looks

| Look | What it is |
| --- | --- |
| Today | Three's fat lines, exactly as on prod. |
| B Current | A thin bright centre with a tight glow built into the strand (so phones get it too), and soft light drifting along it the way the money goes: shoppers to business, buyer to seller. |
| D Ribbon | A flat band that turns round the curve, brighter where it turns side-on. A faint thread runs down its middle so a far ribbon (thinner than a pixel) still reads as a line. |

Rules kept in every look:

- **No haze** (founder 2026-11-21). The glow stays inside each strand. Fog fades a strand out instead of tinting it toward the background.
- **No hint of amounts** (ticket 250). Same width, speed and spacing on every strand.
- **Colour modes keep their meaning.** Strands still run from the crowd colour to the business colour, and the brightness for picked, you, dimmed and supply lines is unchanged.
- **Reduced motion is a still frame.** The strands run on the glass clock, which only moves while the motion is on.
- **The curves don't move.** Every look draws the same curves the map already uses.

## The Switch (Preview Only)

- `/flow-map?strands=today|current|ribbon` picks a look. A Preview with no link opens on B Current.
- A pill on the map (desktop: top, by the card; phone full-screen: above the hint) switches looks and updates the link, so a look can be shared.
- Production always draws Today with no pill. The server decides this in `app/(public)/flow-map/page.tsx` (`pickStrandLook`), so an early merge changes nothing on prod.

## What Changed

- `components/flow-map/silo/strand-geometry.ts` (new): the strand maths as plain arrays: segments with position along the strand, ribbon mesh, parallel-transport frames, per-strand seeds.
- `components/flow-map/silo/strands.ts` (new): the shaders and `StrandSet`, one object per strand set in any look, with reveal (arrivals grow in) and fade.
- `components/flow-map/silo/strand-looks.ts` (new): the look names and the Preview pick. Kept free of three so the HUD chunk doesn't load it.
- `components/flow-map/silo/SiloScene.tsx`: Links, PendingLinks, Arrivals, YourLineDraw, SupplyLinks and TrailPath draw through `StrandSet`.
- `components/flow-map/silo/SiloExperience.tsx`, `silo.css`: the pill.

## Checks

- `tests/collective-strands.test.ts` (new): segment counts, position along the strand runs 0 to 1 and adds up to the curve length, colour runs start to end, ribbon width and taper, unit normals, frames, seeds, look parsing, production never picks a look.
- `npx tsc --noEmit`, eslint on the changed files, `npx vitest run`.
- Local, demo tower, headless Chrome on Metal: desktop 1440×900 and phone 390×844, at rest, an arrival, Follow a Dollar and Whole Tower for each look. No console errors.
- Speed: phone 60 fps on every look, also with the CPU slowed 4×. Desktop about 40 fps in headless at 2× pixel density with bloom, the same as Today.
- Reduced motion: two frames 1.5s apart are identical on every look.
- `e2e/collective-navigation.spec.ts` against the local server: 10 pass, 13 fail. The same 13 fail on untouched main (1e4062f), so this branch didn't cause them. The spec was last changed 2026-11-06, before phone full-screen (268–270) and demo arrivals (247), and CI doesn't run it.

## Left As Is

- The pending dashed line (a signed-in member's receipt waiting for approval) can't be shown in demo, so it hasn't been looked at in the new looks. It uses the same shader with dashes.
- A real iPhone check is the founder's.
- Pulses, bloom, tone mapping and the home close-up are unchanged.
