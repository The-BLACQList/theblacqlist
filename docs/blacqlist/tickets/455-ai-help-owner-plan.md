# Ticket 455: AI Help on Events and Jobs Follows the Owner's Plan

**Phase:** V1.5 · **Priority:** P2 · **Status:** Merged #712 (`52a712ad`) 2026-12-23
**Depends on:** 242 (AI Help by Plan), 453 (events follow the owner's plan for photos).
**Branch:** main, in one PR with 454 and 456.
**Gates:** None. No migration, no flag. Live on merge.
**Decision record:** founder, 2026-12-23: "fix these".

## Why

An event is its own listing, always on Free, because plans cover business pages. The editor read that and told Growth owners "AI help comes with Starter". The server refused them too. Jobs had the same fault.

## What Was Done

- `lib/ai/helpTier.ts`: an event or a job follows its owner's plan. Every other page follows its own.
- The editor and the server both use it, so they agree.
- If the plan can't be read, the editor shows no help and the server says to try again. Neither asks the owner to buy what they have.

## Not Included

- The monthly allowance stays per page, so each event or job has its own. The 10 a day limit per page and the monthly spending ceiling still apply.

## Done When

- A Growth owner gets AI help on an event and on a job.
- A Free or Starter owner is told it comes with a higher plan.
