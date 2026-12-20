# Ticket 414: Plan Your Saturday

**Phase:** V1.5 · **Priority:** P1 · **Status:** Built (12-20), in review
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

## As Built (12-20)

- **Where the places come from.** This week's pick, then saved places (newest 30), then the other picks. Only places you go to (physical or hybrid), never one closed that Saturday. A holiday or one-off hours override for that date wins over the weekly hours. Known-open places come first; then, because few owners list hours yet, places with no hours listed fill the rest, reading "Hours Not Listed · Check Before You Go" (founder 12-20, after the card didn't show on their account: 12 of 901 staging places list hours). Home-city places first within each. Never one place twice. No card when there are none. The Friday reminder leaves the hours line out for such a place.
- **The plan.** `saturday_plans`: one private row per member per Saturday, RLS own-only, CASCADE on the profile and the listing. Add to Saturday writes `planned` with the place. Not This Week writes `skipped`, and the card stays hidden until the next Saturday's week. Change Plan and Undo remove the row. Members may only update `status`, `listing_id` and `updated_at`, so the action updates this Saturday's row and inserts when there is none (a supabase-js upsert sets every column and is refused).
- **Undo.** Not This Week doesn't re-render the page, so the card keeps an Undo until the member leaves.
- **A plan whose place closes that day** still shows, reading "Closed This Saturday".
- **Owners see it too.** The board showed the card for members; it also sits on the owner page, after More Finds, so owners who shop can plan and the e2e can run.
- **The reminder is opt-in.** A new switch, Your Saturday Plan (`notification_prefs.saturday_plan`), off until turned on, per the 12-15 rule that habit emails are opt-in. The card links to it ("Remind Me Friday at 6 PM") only while FEATURE_HABITS is on.
- **The reminder pass** (`lib/notify/saturdayReminder.tsx`, in the hourly notify cron): Friday from 6 PM local, ref `saturday:<date>` so it sends once; the 7 PM and 8 PM runs only catch a missed 6 PM run. It is a capped kind, so it counts toward the 2-a-week alert cap (the Weekly Edit and owner note stay uncapped, D5, 12-14). A member it reaches gets no other alert that run. It needs only its own switch, not Happening Now.
- **GATE-COMMS.** Draft copy: subject "Tomorrow: {Place}", heading the same, "You planned Saturday at {Place}. {Hours} tomorrow. This is the only reminder we'll send for it. Your plan stays private." Preview in Admin, Habit Emails. Nothing sends while FEATURE_HABITS is off in prod.
- **GATE-DATA.** Migration `20270115000000_saturday_plans.sql`. Staging with the PR; prod on the founder's OK. The `notification_prefs` and `notification_sends` changes are skipped where the 361 tables aren't there yet. Without the table the card simply doesn't show.
- **Tests.** `tests/account-saturday-414.test.ts` (picking, card, reads, action, reminder and cap), `tests/notify-361.test.ts` (saturday_plan capped at 2), `tests/migrations/saturday-plans.test.ts`, `e2e/account-plan-saturday-414.spec.ts`.
