# Ticket 413: Your {Month}, Private Progress (G1)

**Phase:** V1.5 · **Priority:** P1 · **Status:** In review
**Depends on:** 385, 409.
**Branch:** main.
**Gates:** **GATE-DATA:** a new table and a profile column. Migration to staging with the PR; to prod only on the founder's OK.
**Flag:** `FEATURE_ACCOUNT_REFRESH`.
**Decision record:** founder, 2026-12-19, My Account round 3: C for members, Blend 1 for owners and sellers, habits G0, G1, O1, O2 ([plan](../product/account-refresh-plan.md)). Board: https://claude.ai/artifact/Q1TEJEJaPuz1Rhbdr3W7Df
**Creative:** v2 notes and the cultural check are folded in below (DR-013, DR-015 PROPOSED).

## Scope

1. **Been There:** a quiet tap on a weekly pick, on Found for You and on the record.
   - Stored in a new `pick_visits` table (member, listing, pick week, tapped at).
   - RLS: only the owner of the row.
2. **Your {Month}:** a private section on the member page, headed "Private to You".
   - Shows that month's picks, each with its pick date. A tried pick shows a flat stamp with a month-first date; an untried one shows "Been There?".
   - One line of plain count ("1 pick tried this month."). No bar, no percentage, no "of".
   - Closes quietly at 00:00 on the 1st (December: 00:00 on 2 Jan, rule R4), and untried picks drop out. A close never sends anything.
   - Starts after the member's first Thursday.
3. **Hide Progress and Stamps:** a 44px switch in Settings, Privacy (`profiles.hide_progress`). It hides the record and the stamps, and stops anything being sent about them.

## As Built (12-20)

- **Picks are kept.** The weekly cover pick wasn't stored anywhere, so the page keeps it after rendering (`pick_visits.picked_at`, service client, as `bumpVisit` does). Been There sets `tapped_at`, and tapping again clears it. Rows can't be deleted; a row goes when its member or its place goes (CASCADE).
- **One row a week.** If the cover changed mid-week, the tried row wins; otherwise this week's shown pick.
- **Where Been There shows:** on the Found for You hero and on the record only, not on More Finds, so there's one stamp a week.
- **Which month:** a tried pick sits in the month it was tried; an untried one in its pick date's month. "Your Pick, Dec 3" is that week's Thursday.
- **Off:** when the switch is off, before the first Thursday, or when any read fails, there's no record, no hero button and nothing kept.
- **Placement (founder 12-20):** Your {Month} sits between the Found for You hero and More Finds, on the member page and the owner page alike.
- **Migration:** `20270114000000_pick_visits.sql`. Members can read and add their own rows and update `tapped_at` only. No delete.

## Rules

- Never public. Never on a business page.
- No shame copy.
- The Collective stays out.

## Done When

- RLS tests pass.
- e2e covers the tap, the record, and the switch hiding it.
- R1 edge tests pass; tests show nothing sent or queued in the window (R2), no count line in the window (R3), the December close at 2 Jan (R4), and no more than 5 rows (R5).

## Creative Notes (v2 review, 12-19)

Source: Creative review notes, `creative-studio/projects/blacqlist-my-account/reviews/2026-12-19-r3-v2-notes-for-software.md` (12-19). Folded in as build requirements; DR-012/013/014 stay PROPOSED until Creative confirms.

- **D4 The switch:** a real, focusable switch labelled "Progress and Stamps", on by default, with its state announced. No "Hide … Off" double negative.
- **D4:** a new stamp is announced once, then never again.
- **D3:** turning it off hides progress and stamps everywhere.

## Cultural Rules (Creative check, 12-19, proposed DR-015)

Source: `creative-studio/projects/blacqlist-my-account/reviews/2026-12-19-cultural-g1-your-december.md`. Overall level 2, no BLOCKER. As drawn, G1 names no holiday and has no kinara cue; the risk is in behaviour.

**The window:** 26 Dec 00:00 to 1 Jan 23:59 in the member's local time. The zone is `notification_prefs.timezone` (ticket 361) through `cleanTimezone`, else `FALLBACK_TIMEZONE` (America/New_York).

- **R1:** one shared, date-only helper defines the window. Unit tests cover the edges (25 Dec 23:59, 26 Dec 00:00, 1 Jan 23:59, 2 Jan 00:00) and a non-Eastern zone.
- **R2:** G1 sends nothing inside the window: no alert, push, email, "Been There?" reminder, close notice or recap teaser. Nothing is queued to fire when the window ends.
- **R3:** no running total inside the window. The count line doesn't render. Rows and their dated stamps stay.
- **R4:** December closes at 00:00 on 2 Jan, not on 1 Jan, which is Kwanzaa's Day of Meditation. No close sends anything, in any month.
- **R5:** at most 5 rows a month. Never 7 or more stamps in one view on any G1 or stamps surface. One stamp per row, never side by side, and no shared line under a set of stamps.
- **R6:** existing stamps render static. Only the stamp just tapped animates, once. Stamps are never revealed one after another.
- **R7:** no holiday or Kwanzaa content in G1, in any month: no principle names, Swahili terms, holiday names, greetings, seasonal stamps, or red and green. G1 never sits beside or links to campaign content.
- **Year Recap (7 Jan):** fine as long as it carries no holiday wording.
- **Consultation** with people who keep Kwanzaa is recommended. Creative's operator decides, and it doesn't hold the build once R1–R7 are in.
