# Ticket 332: Cue Produce Example Without "Black-owned"

**Status:** Open PR. Copy only, no migration.

## Why

The founder on 7 Dec, looking at the home search bar: "For the ask Cue, we don't need to say "Black-Owned" produce. We can just say produce."

Every listing on The BLACQList is assumed Black-owned (same call as the card pills, 2026-10-16), so the word adds nothing to an example ask.

## What Changes

| Where | Change |
|---|---|
| `lib/assistant/examples.ts` | "Who sells Black-owned produce in Chicago?" → "Who sells produce in Chicago?" Shown as placeholder text on the home bar and in the Cue panel. |
| `docs/blacqlist/tickets/331-types-refresh.md` + index | Status: Merged #480 `982e1f7e` (standing order: fold into the next real PR). |

## Checks

- No test or other code names the old wording; `tests/cue.test.ts` checks the list by position only.
- The ask still names a need (produce) and a city (Chicago), so Cue answers it as before (148/169 criteria).

## Left As Is

- "How do I switch to Black-owned bath products?" in the same list, not part of the founder's ask.
- Older ticket docs (148, 169) that quote the old ask as a test case: historical record.
