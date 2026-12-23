# 472: The full layout names Ally only

**Founder, 23 Dec 2026:** "fix it" (remove the automatic Black-Owned badge from the full page layout and show the Ally label there).
**Merged:** #717 `58c1d418`, 23 Dec 2026, founder "merge it". Live 12:34 PM ET.

## What was wrong

Since 16 Oct 2026 every page is assumed Black-owned and only Ally is labeled. Terms section 4 says the same. The full layout (`chapters`, Starter and up) never caught up:

- It printed a "Black-Owned" badge, so a paid plan decided whether the badge showed.
- It showed no "Ally" label on Ally pages.

## What changed

- The hero's badge is "Ally" ("Ally Creator" for a creator), and nothing for a Black-owned page.
- The approved Ally line and "What This Means" sit under it, as on the standard page.
- No change to the data, the Terms, or the details an owner picks (including "Black-Owned" under identity).
- Off production only, `/example/<type>?label=ally` shows a sample page as an Ally, for review. Staging has no Ally listing.

## Checks

- Tests: `full-layout-ally-label-472`.
- Browser walk, 23 Dec 2026, on the three sample pages (local, Chromium): all three hero designs at 320, 390 and 1280, each as Black-owned and as Ally, 54 views. No automatic Black-Owned badge anywhere, one Ally label and one line on each Ally view, no sideways scroll, no page errors.
- Not walked: a live Ally listing, an Ally Creator (unit test only), Safari.

## Noticed, not changed

- "What This Means" opens About, "Who We Feature", which defines Black-Owned but never says what an Ally is. The standard page links there too. New wording needs the founder.
