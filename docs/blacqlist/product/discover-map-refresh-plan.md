# The BLACQList: Discover and Map Refresh

**Status:** Planned, not built. Written 2026-12-22.
**Source:** `main` at be399efe, read-only, plus screens of the live site and Preview.
**Goal:** Give Discover, the map and the listing map one whole-page design pass, so the map leads its own page and a card looks finished without a photo.
**Flag:** `FEATURE_DISCOVER_REFRESH` (`discoverRefresh` in `lib/env.ts`), added by 434. Default rule: on in Preview, off in Production until the founder says yes.
**Tickets:** 434–440.

---

## Founder Picks (2026-12-22)

Board: https://claude.ai/artifact/5Q5jTMoDAYkCyF3FzoP6e3, v4 (version 1797948175-5b15). **Build from v4.**

| # | Area | Pick |
|---|---|---|
| 1 | Map page layout | **1A One Compact Row.** Search, Filters and the switch share one row. On a phone, Creators, Events and categories move into Filters. |
| 2 | List and Map switch | **2A In the Top Row,** same place on both pages. On phones it is icons only. Ask Cue is the only thing that floats, as a small round button. |
| 3 | Card | **Blend 1: Cover on Top, Logo by the Name.** The founder asked for a blend of 3B and 3C that keeps both the logo and the cover. |
| 4 | Status marks | **4A One Quiet Pill.** A soft grey pill with an amber icon; Certified is the one dark pill; a business with no owner shows no mark. |

**Smaller calls.** These go ahead on their defaults; the founder was told and has not objected:

| # | Call | Default |
|---|---|---|
| 5 | Legend | 5A: only the marks in view, drawn like the marks on the map. |
| 6 | Counts | 6A: one line says where the rest are. "Trusted first" becomes "Claimed First". |
| 7 | Listing map | 7A: the same mark and buttons as the main map. |
| 8 | For Business | 8A: show a large example logo pin beside "Your Logo on the Map". |

---

## Where We Start

- **669 of 671** businesses on the map have no owner, so the plain card (no cover, no logo) is the normal card.
- **31 of 32** cards on the first Discover page show the same placeholder.
- The map gets **about a third** of a phone screen on the map page, and starts about 340px down on desktop.
- **0 of 671** listings qualify for a gold logo pin today. Two are claimed, both on Free.

These are readings from the live site on 2026-12-22. They will drift; don't put them in tests.

---

## Findings and Where They Go

| No. | Level | Finding | Ticket |
|---|---|---|---|
| B1 | Blocker | The map isn't the main thing on the map page. | 438 |
| B2 | Blocker | The no-photo placeholder is the main picture on almost all cards, in two looks. | 436 |
| B3 | Blocker | With no results, "Open the map" differs from the text by color only (1.39:1). | 434 |
| B4 | Blocker | On a phone, floating buttons cover View Page, tags, tabs and the map credit. | 437 |
| B5 | Blocker | No zoom buttons on the phone map. | 434 |
| S1 | Should | Status shows in blue, yellow and amber, and "Unclaimed" is shown to members. | 435 |
| S2 | Should | The legend shows a gold pin nobody has yet and leaves out the dark pin that is there. | 439 |
| S3 | Should | Dots nearly vanish on built-up areas (2.3 to 2.7:1). | 439 |
| S4 | Should | Phone focus reaches the Map button first (437). Groups probably can't be reached by keyboard (439). | 437, 439 |
| S5 | Should | Tags are 10 to 11px, and some text is heavier than 600. | 434 |
| S6 | Should | "All Filters (1)" lights up when only a city is chosen. | 437 |
| S7 | Should | Counts disagree between the list and the map, with no reason given. | 438 |
| S8 | Should | Gold is too faint on light: the selected card's border (2.23:1) and the focus ring on pins (1.96:1). | 434, 439 |
| S9 | Should | Place names are pale, and road shields look like our groups. | 439 |
| S10 | Should | The "How You Get It" choices look like plain text in the filter sheet. | 434 |
| S11 | Should | The listing map uses a third pin style and different buttons. | 440 |
| S12 | Should | For Business sells a logo pin but never shows one. | 440 |

---

## Tickets and Order

| Order | Ticket | Covers | Waits On |
|---|---|---|---|
| 1 | [434 Fixes With No Pick, and the Flag](../tickets/434-discover-map-fixes.md) | B3, B5, S5, S8 (cards, focus ring), S10, copy | — |
| 2 | [435 One Quiet Status Pill](../tickets/435-quiet-status-pill.md) | S1 | 434 |
| 3 | [436 The New Card](../tickets/436-discover-card-cover-logo.md) | B2 | 435 |
| 4 | [437 Top Row and Switch](../tickets/437-discover-top-row-switch.md) | B4, S4, S6 | 434 |
| 5 | [438 Map Page Layout](../tickets/438-map-page-layout.md) | B1, S7 | 436, 437 |
| 6 | [439 Marks, Legend and Labels](../tickets/439-map-marks-legend-labels.md) | S2, S3, S4 (groups), S8 (pins), S9 | 434 |
| 7 | [440 Listing Map and the Example Pin](../tickets/440-listing-map-example-pin.md) | S11, S12 | 439 |

- One worktree and one PR per ticket. Each merges on the founder's OK.
- The flag flips on prod once, after all seven are on main and the founder has walked Preview.
- **Shared files.** The Signed-In Refresh (425–432) may still be building. `components/ui/status-badge.tsx` and `app/globals.css` are the files both touch. Rebase before opening each PR, and keep the new looks additive.

---

## Build Rules

**Settled map rules. Don't reopen these.**

1. Calm Map (244): each business is drawn once, groups are circles with a count, and the count is the only number on the map. No trust marks, no rank numbers.
2. Pins (266): a gold teardrop with a logo is claimed on Starter or higher. A smaller ink teardrop with one letter is claimed on Free. A dot is a business with no owner. Selection shows by size and edge, never by color alone.
3. Short screens (285), See on Map (352), Ask Cue on the map (335) and the off-map line (349) keep working.

**Kit.**

4. Nothing under 12px. Body text is 16px at 1.5. No weight above 600. Eyebrows are Inter 600, 13px, +0.08em, caps.
5. Jost for names and headlines. Inter for everything else.
6. No faint gold (#C4A065) on light surfaces. Gold text on light is Amber #8F6600. The gold pin keeps its dark outline, 2px or more. Ask Cue stays gold on light, with its dark words and dark disc (Creative ruling).
7. #ECEBEF only behind photos, pills and insets.
8. No lettered tiles and no stand-in picture for a missing photo. The one letter on the dark map pin is the exception Creative cleared.
9. Title Case for headings, buttons, tabs and labels. "The BLACQList", never bare BLACQList, in UI.

**Access.**

10. Targets are 44px or more. Icon-only buttons have a spoken name, and the switch says which view is on.
11. Tab order follows what the eye sees. Nothing floats over the focused item.
12. The map credit is never covered.

**Card conditions from Creative** ([blend check](#inputs)).

13. C1: under 330px of card width, the category runs above the logo row and the logo is 44px. "9:00 AM" never splits across lines.
14. C2: a cover is never taller than a square, with a central crop. Extra height becomes space under the text.
15. C3: the logo is decorative (empty alt), because the name is beside it. The cover uses the owner's own description, or empty alt. Never a made-up one.
16. C4: the board's demo photo never appears on a real business. If it is used outside the board, record its source and licence first.

**The flag.**

17. With the flag off, every touched page renders as it does today. Prove it by comparing HTML with main.
18. Keep today's tracking, tour hooks and links: `#discovery-search`, `section[aria-label="Discovery results"]`, `[data-tour="save-listing"]`, `[data-tour="map"]`, `data-map-sheet`, `data-see-on-map`, and the Sponsored tracking on cards.

---

## Not in This Plan

- The Collective's map (`/flow-map`) and the Shop's Product Map.
- The home page map band. It was checked and kept.
- Cards on the home page and in Related on listing pages. They keep today's card.
- Removing the old gold across the whole site, which stays with the Signed-In Refresh clean-up after its flip.

---

## Still Unproven

- Nobody has seen a real gold logo pin on the live site. 440 checks one on staging before For Business shows it.
- The gap between the list and the map (765 and 671) is most likely listings with no location. 438 counts them directly instead of subtracting.
- Real owner covers and logos may crop badly. 436 tests with real uploads from staging.
- Brand fonts on map labels need glyph files the map can load. 439 tries it, and keeps today's font if it doesn't work.

---

## Inputs

- Review files: `software-agent-bundle/projects/theblacqlist/qa/discover-map-review-2026-12-22/` (`SHOTS.md`, `software-notes.md`, `brand-studio-audit.md`, `brand-studio-recheck-v1.md`, `board/`).
- Creative Studio: `creative-studio/projects/blacqlist-discover-map/reviews/`. The blend check is `2026-12-22-board-v3-card-blends.md`: no blockers, Blend 1 recommended with C1–C4. Creative's DR-001 records the picks as PROPOSED. Creative has not checked keyboard use, or the phone map strip with a logo.
