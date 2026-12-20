# Ticket 414: Plan Your Saturday

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 409.
**Branch:** main.
**Gates:** **GATE-DATA** (plan row) and **GATE-COMMS** (the Friday reminder's copy). The card can ship without the reminder.
**Flag:** `FEATURE_ACCOUNT_REFRESH`.
**Decision record:** founder, 2026-12-19, My Account round 3: C for members, Blend 1 for owners and sellers, habits G0, G1, O1, O2 ([plan](../product/account-refresh-plan.md)). Board: https://claude.ai/artifact/Q1TEJEJaPuz1Rhbdr3W7Df
**Creative:** Blend 1 recheck pending; its build blockers are added here before work starts.

## Scope

1. **The card:** "Plan Your Saturday · {Date}". Pick one of three places open on Saturday, near saved places or picks, each with its hours.
2. **Add to Saturday:** saves one private plan. Not This Week hides the card until next week.
3. **Reminder:** one at Friday 6 PM local, then nothing.
   - It counts toward the 2-a-week alert cap with the Weekly Edit.
   - It turns off in Settings, Alerts.
4. **Map:** the map strip comes in 416, where the Shop's map lives.

## Done When

- Unit tests for picking 3 open places.
- e2e covers the plan saved and hidden.
- The alert cap is tested.
