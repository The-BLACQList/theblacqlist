# Ticket 467: Get in Touch

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 464.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_GROW_NETWORK`.
**Decision record:** founder, 2026-12-22, Grow Your Network ([plan](../product/grow-your-network-plan.md)): B, Need Tabs, plus picks 2–6. Board: https://claude.ai/artifact/WZCBCZLpcCUCbuCCpVb8xP

## Why

Most places have no owner on the site yet (3 of 779 are claimed), so most cards can't take an intro. The owner can still reach them, and can invite them to claim their page.

## Scope

1. **The Get in Touch sheet,** as board v2: "Reach {Place} Directly", one line on why there's no intro, Visit Website and Call (each only when the page has one), then Invite Them.
2. **Invite Them:** "Copy this note to send by text, email or DM." The note links to `https://theblacqlist.com/claim/{listing id}`. Copy turns to "Copied" for 2 seconds. We send nothing.
3. **Claimed places with intros off,** and all claimed places while `FEATURE_MESSAGING` is off, show View Page only.
4. **Events:** `grow_network_website`, `grow_network_call`, `grow_network_invite_copied`.

## Code Facts (main at 08fd0d30)

- The claim page exists at `app/(public)/claim/[listingId]/page.tsx`.
- On prod, 664 of 779 places have a website.

## Build Rules

From the plan: 6, 7, 11.

## Done When

- A place with no website shows no Visit Website, and a place with no phone shows no Call.
- The copied link opens that place's claim page.
- Nothing is sent from our servers.
