# Ticket 364: New Since You Last Looked, Remind Me, and Back-in-Stock Events

**Phase:** V1.5 · **Priority:** P1 · **Status:** In progress, `staging/shop`
**Depends on:** 219 (Saved Lists), 361 (notification prefs).
**Gates:** behind `FEATURE_HABITS`; the lists page itself needs `FEATURE_MARKETPLACE_OPEN`. Ships to `staging/shop` and reaches production with the Shop.
**Decision record:** founder, 2026-12-15: habit scope "Above + Weekly Edit"; opt-in through Settings, calm cards and a Remind Me switch on lists. Plan: `docs/blacqlist/product/habit-plan.md`, B4.

## Why

The list a shopper saved is the best reason to come back. This ticket shows what changed since their last visit, lets them ask for a reminder on the day they shop, and records when an item they picked can be bought again. Ticket 365 sends the emails.

## Scope

- **Migration `20270108000000_list_alerts.sql`:**
  - `shopping_lists`: `seen_snapshot` and `seen_at` (what the lists matched at the last visit), `alert_snapshot` (what the last New on Your Lists email told them, for 365), `remind` (Remind Me, only with a repeat day; a CHECK holds it).
  - `stock_events`: a row when a seller variant can be bought again (was off, unpriced or at 0, now isn't). Written by a `SECURITY DEFINER` trigger on `product_variants`, so every restock path is caught and a seller's edit never trips on RLS. One open row per variant. Service role only.
- **New Since You Last Looked:** a strip above Your Saved Lists naming each list with new options since the last visit (or since last shopped, before a first visit). The visit then becomes the new mark, written only for lists that changed. Shopping a list also moves the mark.
- **Remind Me:** a switch in Edit, shown once a repeat day is picked: "An email on {day} morning to shop this list again." Turning it on also turns on Reorder Reminders (the opt-in), with the browser's time zone. Clearing the day clears it. The card shows "Reminder On". If the email switch doesn't save, the dialog says so.
- With the flag off the page is as before, including "We don't send reminders yet."

## Tests

- `tests/list-alerts-364.test.ts`: the count and its fallback, flag off, the mark written only on change, Remind Me needs a day and clears with it, the route (flag off 400, turns on Reorder Reminders with the zone, says so on a failed save).
- `tests/migrations/list-alerts.test.ts`: Remind Me CHECK, snapshot CHECKs, one event per restock from 0, off and unpriced, none when nothing came back, one open event per variant, a signed-in seller can restock while members can't touch `stock_events`, twice-safe and DOWN.

Staging: applied 2026-12-15 via `sq.sh`; read back 4 new list columns, RLS on `stock_events`, no anon or member access, trigger present and `SECURITY DEFINER`.
