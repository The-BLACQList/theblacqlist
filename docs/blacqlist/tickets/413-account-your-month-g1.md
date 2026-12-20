# Ticket 413: Your {Month}, Private Progress (G1)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 385, 409.
**Branch:** main.
**Gates:** **GATE-DATA:** a new table and a profile column. Migration to staging with the PR; to prod only on the founder's OK.
**Flag:** `FEATURE_ACCOUNT_REFRESH`.
**Decision record:** founder, 2026-12-19, My Account round 3: C for members, Blend 1 for owners and sellers, habits G0, G1, O1, O2 ([plan](../product/account-refresh-plan.md)). Board: https://claude.ai/artifact/Q1TEJEJaPuz1Rhbdr3W7Df
**Creative:** Blend 1 recheck pending; its build blockers are added here before work starts.

## Scope

1. **Been There:** a quiet tap on a weekly pick, on Found for You and on the record.
   - Stored in a new `pick_visits` table (member, listing, pick week, tapped at).
   - RLS: only the owner of the row.
2. **Your {Month}:** a private section on the member page, headed "Private to You".
   - Shows that month's picks, each with its pick date. A tried pick shows a flat stamp with a month-first date; an untried one shows "Been There?".
   - One line of plain count ("1 pick tried this month."). No bar, no percentage, no "of".
   - Closes quietly on the 1st, and untried picks drop out.
   - Starts after the member's first Thursday.
3. **Hide Progress and Stamps:** a 44px switch in Settings, Privacy (`profiles.hide_progress`). It hides the record and the stamps, and stops anything being sent about them.

## Rules

- Never public. Never on a business page.
- No shame copy.
- The Collective stays out.

## Done When

- RLS tests pass.
- e2e covers the tap, the record, and the switch hiding it.

## Creative Notes (v2 review, 12-19)

Source: Creative review notes, `creative-studio/projects/blacqlist-my-account/reviews/2026-12-19-r3-v2-notes-for-software.md` (12-19). Folded in as build requirements; DR-012/013/014 stay PROPOSED until Creative confirms.

- **D4 The switch:** a real, focusable switch labelled "Progress and Stamps", on by default, with its state announced. No "Hide … Off" double negative.
- **D4:** a new stamp is announced once, then never again.
- **D3:** turning it off hides progress and stamps everywhere.
- **Before build:** Creative's cultural check of "Your December" (Kwanzaa, 26 Dec–1 Jan) is underway. It covers stamps building up over those days, seven at once, the month closing on 1 Jan, kinara echoes, the Ujamaa reading and the wording. 413 waits for its rules file.
