# Ticket 414: Plan Your Saturday

**Phase:** V1.5 · **Priority:** P1 · **Status:** Reworked into a planner (12-20), awaiting founder
**Depends on:** 409.
**Branch:** main (PR #666).
**Gates:** **GATE-DATA** (the `saturday_plans` table) and **GATE-COMMS** (the Friday reminder's copy, and the AI box's fine print).
**Flags:** `FEATURE_ACCOUNT_REFRESH` (on in prod: merge = live). `FEATURE_SATURDAY_AI` for Tell Us Your Day (closed by default everywhere).
**Decision record:** founder, 2026-12-19, My Account round 3: C for members, Blend 1 for owners and sellers, habits G0, G1, O1, O2 ([plan](../product/account-refresh-plan.md)). Board: https://claude.ai/artifact/Q1TEJEJaPuz1Rhbdr3W7Df

## Founder Feedback and Picks (12-20)

- **Feedback** on the first build (one place from three): "plan your saturday doesn't have any times or any kind of itinerary or travel info or help. Needs work to help generate a real plan and schedule. That could range anywhere from 1 item to an entire day's plan including travel times, etc."
- **Shape:** a card on My Account plus a planner page, `/account/saturday`.
- **Planning:** Build My Day (One Stop, Half Day, Full Day), then edit. Plus an AI box, Tell Us Your Day.
- **Travel:** an estimate from distance (Drive or Walk), plus Open Route in Google Maps. No paid routing.
- **Ship order:** hold #666 and build the planner on the same branch.

## Scope

1. **The card** (member and owner home):
   - No plan: "Plan Your Saturday · {Date}", the One Stop, Half Day and Full Day buttons into the planner, and Not This Week.
   - Planned: a short timeline (up to 4 rows, then "+N More"), with Open My Plan.
2. **The planner page:**
   - Start time, Drive or Walk, the day length, and Build My Day.
   - A timeline of stops with times, travel between them, hours and help lines.
   - Each stop can be swapped, moved, resized or removed. Add a Stop.
   - Save Plan, Open Route in Google Maps, Add to Calendar (.ics), Not This Week and Clear Plan.
3. **Tell Us Your Day** (behind `FEATURE_SATURDAY_AI`): the member types what they want; the AI picks from their own places, and our planner builds the times.
4. **Reminder:** one email, Friday from 6 PM local, listing the day. It's opt-in, counts toward the 2-a-week cap, and sends once.
5. **Map:** the map strip comes in 416, where the Shop's map lives.

## Done When

- Unit tests cover templates, events, hours, the max leg, travel maths, retime, help lines and route URLs.
- The save action refuses places outside the member's pool.
- The AI keeps to the allow-list, falls back on junk output, and the rate limit and kill switch hold.
- The reminder still counts toward the cap.
- e2e builds a Half Day, saves, reloads and removes a stop.
- A Preview walk at 390 and 1280.
- The founder OKs the planner. The prod migration runs before the merge.

## As Built (12-20)

- **The plan row.** `saturday_plans` holds one private row per member per Saturday.
  - Columns:
    - `status` (planned or skipped);
    - `start_time`;
    - `travel_mode` (drive or walk);
    - `stops`, a jsonb array of `{listing_id, starts 'HH:MM', minutes 15–240, kind place|event}`.
  - CHECKs:
    - at most 8 stops;
    - a planned row has at least one stop;
    - a skipped row has none.
  - RLS: own rows only.
  - Members may update only:
    - `status`;
    - `start_time`;
    - `travel_mode`;
    - `stops`;
    - `updated_at`.
  - So the save updates this Saturday's row and inserts when there is none (an upsert sets every column and is refused).
  - The migration is `20270115000000_saturday_plans.sql`, rewritten in place: it was never on prod, and staging had 0 rows.
  - CASCADE on the profile.
- **Where the places come from** (`lib/account/saturdayData.ts`):
  - saves (newest 30);
  - this week's picks;
  - up to 60 places within 10 mi of home (the member's home place, else the city centre);
  - events that Saturday.
  - All are visitable only (physical or hybrid).
  - A one-off hours override for that date wins over the weekly hours.
  - Few owners list hours yet, so a place with none still comes in, reading "Hours Not Listed · Check Before You Go".
- **The engine** (`lib/account/saturdayPlanner.ts`, pure):
  - **Day lengths:** One Stop is 1 stop, Half Day 3, Full Day 6. The start defaults to 10 AM, with choices from 8 AM to 2 PM in 30-minute steps.
  - **Visit kinds:** each category maps to a kind with a usual length and time of day (coffee in the morning, lunch from 11:30, dinner from 5 PM).
  - **Services:** ones nobody visits on a day out are left out.
  - **Events** keep their times.
  - **Filling the day:**
    - saved places come first, then picks, then nearby;
    - nearest to the last stop, within 20 mi by car or 1.5 mi on foot;
    - never the same place twice;
    - known hours must cover the visit.
  - **Travel estimate:**
    - Drive: miles × 1.3 at 25 mph, plus 5 minutes to park.
    - Walk: miles × 1.2 at 3 mph.
    - Rounded up to 5 minutes. With no coordinates it reads "Travel Time Unknown" and allows 15 minutes.
  - **After every edit** the day is retimed. Help lines are words, not colour: closes before you arrive, an event start, hours not listed, a long drive.
  - **The route** is a Google Maps directions link with up to 8 stops.
- **Saving.** `saveSaturdayAction` checks each place against the member's pool, or a published visitable listing, then retimes on the server and writes. Not This Week, Undo and Clear Plan work as before.
- **Add to Calendar.** `app/account/saturday/calendar/route.ts` returns an .ics file with one event per stop. It is signed-in and own-plan only.
- **Tell Us Your Day** (`lib/ai/saturdayPlan.ts`, `lib/actions/account/tellUsYourDay.ts`):
  - **Input:** up to 300 characters. Emails, phone numbers, street addresses and links are taken out before the model sees them.
  - **The model sees** a numbered list of up to 40 of the member's own places: name, sort of stop, how they know it, distance, and event start. Never the member's name, email, address or home point.
  - **It answers** with a JSON length, start, mode and place codes. Codes it wasn't offered are dropped, and our planner builds the day with its picks first. Our code writes every word shown.
  - **Limits:**
    - 5 a minute and 20 a day per member;
    - the AI kill switch;
    - the monthly ceiling;
    - its own 20% share of the monthly budget.
  - **Fallback:** anything that fails builds the day the usual way.
  - **Storage:** the audit row keeps the agent, model, outcome and tokens; nothing the member typed is stored or logged.
  - **Mock mode** (no key) answers by keyword matching, so the box works on a Preview without a paid call.
  - **Fine print (GATE-COMMS):** "Our AI helper drafts from places near you. We don't keep what you type."
- **The reminder** (`lib/notify/saturdayReminder.tsx`, in the hourly notify cron):
  - **When:** Friday from 6 PM local, ref `saturday:<date>` so it sends once.
  - **Opt-in:** the Your Saturday Plan switch (`notification_prefs.saturday_plan`), off until turned on.
  - **Cap:** it is a capped kind, so it counts toward the 2-a-week alert cap. A member it reaches gets no other alert that run.
  - **What it sends:** it reads the stops through the planner with that Saturday's hours, so places that left the site drop out, and a day with none left sends nothing.
- **GATE-COMMS draft copy** (the reminder):
  - Subject: "Tomorrow: {First Stop}" or "Tomorrow: {First Stop} and N More Stops".
  - Heading: "Tomorrow Starts at {Time}".
  - Each stop: time, name, travel and hours.
  - Buttons and links: Open My Plan, Open Route in Google Maps.
  - Closing line: "Travel times are estimates. This is the only reminder we'll send for it. Your plan stays private."
  - Preview: Admin, Habit Emails.
  - Nothing sends while FEATURE_HABITS is off in prod.
- **Tests:**
  - `tests/account-saturday-planner-414.test.ts` (engine)
  - `tests/account-saturday-data-414.test.ts` (reads)
  - `tests/account-saturday-414.test.ts` (card, planner, calendar, actions, reminder and cap)
  - `tests/ai-saturday-414.test.ts` (Tell Us Your Day)
  - `tests/notify-saturday-414.test.ts` (reminder email)
  - `tests/notify-361.test.ts` (saturday_plan capped at 2)
  - `tests/migrations/saturday-plans.test.ts`
  - `e2e/account-plan-saturday-414.spec.ts`
