# Ticket 414: Plan Your Day

**Phase:** V1.5 · **Priority:** P1 · **Status:** Built (12-20) on PR #666; waits for the founder's OK
**Depends on:** 409.
**Branch:** main (PR #666).
**Gates:**
- **GATE-DATA:** the `day_plans` table, and the pref and kind rename.
- **GATE-COMMS:** the reminder copy, and the AI box's fine print.

**Flags:**
- `FEATURE_ACCOUNT_REFRESH` is on in prod, so merging makes this live.
- `FEATURE_PLAN_AI` (renamed from `FEATURE_SATURDAY_AI`) covers Tell Us Your Day. It is off by default everywhere.

**Decision records:**
- Founder, 2026-12-19, My Account round 3: C for members, Blend 1 for owners and sellers, habits G0, G1, O1, O2 ([plan](../product/account-refresh-plan.md)). Board: https://claude.ai/artifact/Q1TEJEJaPuz1Rhbdr3W7Df
- Founder, 2026-12-20, the Plan Your Day workshop. Board v2 (Creative Studio and Brand Studio folded in): https://claude.ai/artifact/MWYrjphzjxeVidWxF5L9mo
  - The workshop folder holds board-v1, board-v2 and `brand-studio-audit.md`.
  - Creative's notes: `creative-studio/projects/blacqlist-my-account/reviews/2026-12-20-plan-your-day-v1-notes-for-software.md`.

## Founder Feedback and Picks

### Round 1 (12-20, the Saturday planner)
- **Feedback** on the first build, which offered one place from three: "plan your saturday doesn't have any times or any kind of itinerary or travel info or help. Needs work to help generate a real plan and schedule. That could range anywhere from 1 item to an entire day's plan including travel times, etc."
- **What came out of it:**
  - a timeline with times, travel estimates (Drive or Walk), hours and help lines;
  - edits;
  - Open Route in Google Maps;
  - an .ics file;
  - Tell Us Your Day.
- That build was walked clean at 6b7a2407.

### Round 2 (12-20, any day and any schedule)
- **Ask:** "I would like the planner to be able to plan around any day and or schedule". Then: workshop it with Creative and Design.
- **First picks:**
  - any day in the next 30 days, one plan per date;
  - a From–Until window plus Busy times;
  - the name **Plan Your Day** at `/account/plan`, with `/account/saturday` redirecting;
  - the card shows the next saved plan, otherwise This Saturday.
- **Workshop picks (all as recommended):**
  - **D1 A: choosing the day.**
    - Up to 3 date chips: Today, Tomorrow, then the next weekend day not already shown.
    - "Pick a Date" opens a month sheet. It reads "Pick a Date · 2 More Planned" when there are other plans.
  - **D2 C, amended: the window.**
    - Window chips that show their times. These replace Half Day and Full Day.
    - From and Until selects.
    - A status line.
    - A Just One Stop switch.
  - **D3 A: Busy in the timeline.**
    - A flat Busy band with 15 minutes allowed before and after.
    - Route Before Busy and Route After Busy appear only when Busy splits the day.
  - **D4 B: the card.**
    - The next plan, then up to 2 more-plan rows, then Plan Another Day.
  - **D5 A:** Your Plans is a list on top of the planner.
  - **D6 A:** what fills a window follows the clock, so evenings get dinner and drinks.
- **Pick 2:** time windows replace Half Day and Full Day. Just One Stop stays, as a switch.
- **Pick 3:** Busy shows only as "Busy". There are no labels: nothing is typed, stored, emailed, exported or sent to the AI.
- **Pick 4: reminder precedence (the DR-016 lean).**
  - The 2-a-week cap holds.
  - Only the first plan of each week gets an email.
  - The plan reminder outranks other capped alerts, except The Edit.
- **Settled by the studio:**
  - **Until can be Midnight.** It is stored as `24:00`, and From runs to 11:30 PM.
  - **Brand Studio** still has to confirm the selected-chip style (white, a 2px ink border, a check). This doesn't block the build.

### Round 3 (12-20, after the walk)
- **Ask:** "looks good. Make sure it's taking the user's current location into account when creating this plan."
- **Built:** a Starting From line on the planner. Details are under As Built.

### Round 4 (12-20, See the Day)
- **Ask (after the Preview):**
  - "Why is travel time unknown?"
  - Distance and time markers between stops.
  - The reason for each stop ("breakfast, coffee, lunch, a show…"), so the day is easy to picture.
  - A workshop with Creative and Design.
- **Why it said Unknown:**
  - Events had no map point (`listing_details_event` has an address only).
  - The leg after Busy had no known start.
  - A few places have no pin.
- **Boards** (`software-agent-bundle/projects/theblacqlist/plan-your-day-visual-workshop-2026-12-20/`):
  - v1, frozen: https://claude.ai/artifact/RoD73Tg6LpRuoHnFJGNNLw
  - strip board: https://claude.ai/artifact/QJPEP3ZrXiUfKgFBRGymbB
  - Creative's notes: `creative-studio/projects/blacqlist-my-account/reviews/2026-12-20-plan-your-day-r4-notes-for-software.md`
  - Brand's audit: `brand-studio-audit.md`
- **Founder picks:**
  - **Events:** venues are mapped when an event is saved, plus a one-time fill (GATE-DATA).
  - **After Busy:** the leg is measured from the stop before Busy and says so ("from Long Table Kitchen"). Busy keeps no place.
  - **Legs:** the quiet line between stops, with a Leave By time: "Leave by 10:50 AM · About 10 min drive · 1.4 mi".
  - **Purpose:** under the time, plus a why line on the card.
  - **Map:**
    - beside the list on a computer, behind a button on a phone;
    - static and non-focusable, with numbered pins (plan map only);
    - Open Route in Google Maps, split at Busy.
  - **First leg:** above stop 1, as a Starting From card: "From Your Location · Leave by about 9:55 AM · About 5 min drive · Under 1 mi". It is rounded because the location is rounded.
  - **Add to Calendar:** always shown, beside Save Plan. One tap saves the plan, then downloads the .ics.
  - **Day strip (12-21): S-A Hour Ruler + Key.** Workshopped on the strip board (v3; Creative and Brand found no blockers).
    - The summary lines come first, outside the picture: "5 Stops · 9:55 AM to 5 PM" and "Busy 2 to 3 PM · 40 min Driving · 40 min Free".
    - Hour ticks run above a taller bar. Stop blocks are numbered and sized to time. "Busy" sits under its flat grey block, never inside it (inside overflows at 320).
    - A numbered key (`<ol>`) sits under the bar: "1 Coffee 10:00 · 2 Art 11:00 …".
    - The img sentence uses the plan's hours.
- **Settled with Creative (B1–B5, S1–S11):**
  - **Numbering:** stops are numbered on one line down the list, with the same numbers on the strip and the pins.
  - **Lists and summaries:**
    - the plan is an ordered list with headings;
    - the strip's summary sits outside its `role="img"`, and the img sentence is generated;
    - totals add up to the span.
  - **Words:**
    - no miles on the why line;
    - "Picked for You" says why ("Like a Place You Saved", "Because You Chose Art");
    - the free-time line is drawn;
    - the email rows read "Lunch: Kiln Café", and Busy shows its end time.
  - **S7** (a 1px edge on Busy) stays PROPOSED. The build follows Brand Q5 (flat grey); the track outline is 1px #85838A.
- **Purpose words:**
  - **Places:**
    - Breakfast, Coffee, Lunch, Dinner, Drinks, Something Sweet;
    - **Art** for Visual Art & Illustration;
    - **A Visit** for Museums & Galleries and memorial sites;
    - **Shopping** for retail and markets;
    - farm places read Shopping only with a public stand or hours, or when saved or added;
    - community, faith and service places only when saved, added, or from an event.
  - **Events** (by the event listing's subcategory):
    - **A Show** for Theater & Performing Arts, Poetry & Spoken Word, DJs & Live Music, Musicians & Singers, and Dancers & Choreographers;
    - **A Class** for art, cooking and music classes, Education & Tutoring, and dance, fitness, yoga and martial arts studios;
    - **Shopping** for Grocery & Markets, Retail & Gifts and Fashion & Apparel;
    - **An Event** for everything else, including Museums & Galleries, farms, festivals, literary events, and Spiritual & Community.
  - **Title guard:** a title with vigil, memorial, homegoing, funeral, remembrance, commemoration, prayer, worship, service, Watch Night, rally or town hall is always **An Event**.
  - **Dropped:** "A Viewing" (it means a funeral viewing) and "Browse".
- **Round 4 Done When:**
  - every leg shows real miles, or "No Map Pin · About 15 min" when a place truly has none;
  - each stop shows its purpose under the time and a why line;
  - legs show Leave By;
  - the first leg is the Starting From card;
  - the strip is built as S-A Hour Ruler + Key;
  - the map sits beside the list on a computer and behind a button on a phone, with nothing focusable inside it;
  - Add to Calendar works before saving: it saves, then downloads the .ics;
  - the .ics titles and the email rows carry the purpose;
  - unit tests cover purposeOf/whyOf (with the title guard), Leave By, after-Busy from the stop before, the start leg, totals, and geocode on save;
  - the event lat/lng migration has run on staging, and runs on prod only on the founder's OK, before the merge.

### Round 5 (12-21, the Whole Experience)
- **Ask (after the Preview):** "should be clear if I'm shopping in person or online" and "has this gone through the design workshop pass for the whole page/experience?", then "yes, workshop the whole experience".
- **Board:** https://claude.ai/artifact/5kyfGhvWvR9ehdMyiC4LFu (v3). Builder and copies are in `software-agent-bundle/projects/theblacqlist/plan-your-day-experience-workshop-2026-12-21/`.
  - Creative's notes: `creative-studio/projects/blacqlist-my-account/reviews/2026-12-21-plan-your-day-r5-notes-for-software.md` (critic, accessibility and cultural reviews merged), plus the v3 check `2026-12-21-plan-your-day-r5-v3-check.md`. No BLOCKER is left.
  - Brand's audit: no blocks; its fixes are on the board.
- **Founder picks (12-21):**
  - **W1 A, In Person:**
    - each stop shows the street address under its name;
    - shopping stops lead with **In Person** ("In Person · 204 Market Lane");
    - the strip's first line reads "5 In-Person Stops · 9:50 AM to 4:35 PM";
    - the email says "You go to each stop in person."
  - **Addresses in the email and calendar:** the same address the listing page already shows. Nothing more. **Replaced by ticket 503:** name and city only.
  - **W2 B and W3 B, read first:**
    - once a day is built, the setup folds to one plain line ("Daytime · Your Location · Drive") with **Change**, which opens the full setup in place;
    - each stop reads in one look (time, purpose, name, address, why), with **Directions** as its button and **Change** opening Stay, Move Earlier or Later, Swap, Remove and See Their Page for that stop only, closed by **Done**;
    - a saved plan says **Saved to My Account** under the date, and the bar's button reads **Saved** until something changes.
  - **W4 A, Next Up:** on the plan's date only, the My Account card shows the next stop: "Next Up · Leave by 2:30 PM · Art · Kiln Studio" with Directions and Open My Plan, then "Then Something Sweet at 4:05 PM." It shows no street address (Directions has it).
- **Address rule (Creative B1, closed):**
  - The planner reads only `physical` (Storefront) and `hybrid` (Storefront + Online) listings, never jobs, events as places, `traveling` (Mobile / Pop-Up), `service_area` (Comes to You), `virtual` or `national`. A pop-up comes in only as an event, at its venue address.
  - The listing page shows the full street address whenever one is stored. There is no hide field and no by-appointment flag.
  - So a stop on screen shows the address only when the listing page does. **Changed by ticket 503 (December 30):** the email, the .ics `LOCATION` and the Google Maps route carry only the place's name and city.
  - A listing with no street address is never an automatic pick. If saved, its line reads "No Public Address · See Their Page".
  - **Cautions (Creative):** we don't know whether some home-based sellers picked a storefront type. A light check with a few owners is still recommended. Owner control over this is a later founder decision.
- **Words (settled with Creative):**
  - "In Person", never "In Store" or "Shop in Person" ("Shop" is the online Shop).
  - The Starting From card says "Most Stops Are Near Your Start". "Near Your Start" is no longer repeated on each stop.
  - No "Your Setup" label. "Next Up" and "That's Your Day" stay.
  - No "only", "all" or "every" in member copy.
- **Next Up rules:**
  - before the first stop it shows stop 1;
  - "Leave Now" shows only between a stop's leave time and its start;
  - once the stop starts, the card shows that stop's own time, so "Leave Now" never shows for a stop already under way;
  - after the last stop, on that date only, it reads "That's Your Day" with a link to plan another;
  - it uses the member's zone.
- **Tidies (no pick needed):**
  - one kind line under the name, and only where it adds to the purpose;
  - "Hours Not Listed" on the stop, with "Check Before You Go" kept on that stop;
  - prefer places with listed hours when two fit equally (Creative's note 2);
  - the map sticks beside the list on a computer;
  - the email runs in reading order: stops with purpose and address, then Open My Plan, then one route line, with Turn Off Plan Reminders at the foot (GATE-COMMS: exact copy goes to the founder before the merge);
  - account rows say what: "1 PM Lunch · Long Table Kitchen";
  - the calendar event's location is the address.
- **First screen (Creative v3 SHOULD):** Show Map and the route links share one row under the strip, so stop 1 is on the first phone screen at 390×844.
- **Build rules (Creative B2–B4 and SHOULDs):**
  - **Focus:**
    - focus is never lost after Done, Move, Remove or Build Again;
    - the ends of the list use `aria-disabled`, not `disabled`;
    - Remove leaves an Undo row that takes focus.
  - **Announcements:** every Move, Remove, Stay or Swap is announced in the existing polite live region.
  - **Sticky bar:** `scroll-padding-bottom` keeps it from hiding a focused control. Tab through at 390 in Preview.
  - **Buttons:**
    - each one is named for its stop ("Change Stop 2", "Directions to Kiln Studio");
    - Change has `aria-expanded`, and focus moves into its panel;
    - Swap's open state is clear;
    - Saved is said in words, not only with a tick.
  - **Reading order:** time, purpose, name, address, why. The time column wraps at 200% (carried from round 4).
  - **Calendar:** when a saved plan changes, the page says the calendar file is out of date and offers it again.
- **Round 5 Done When:**
  - every stop shows its address (or "No Public Address · See Their Page" when saved without one), and shopping stops lead with In Person;
  - the email rows and the .ics `LOCATION` carry the same address;
  - the setup folds to one line once a day is built, and Change reopens it in place;
  - stop cards read first, with Directions and a per-stop Change panel, and focus and announcements follow the build rules;
  - stop 1 is on the first screen at 390×844;
  - Next Up shows on My Account on the plan's date only, following the Next Up rules;
  - unit tests cover the address rule (no-address listings never picked automatically), the Next Up state by time, and the email and .ics address;
  - Preview walk at 390 and 1280 plus a tab-through at 390;
  - the prod migrations (day_plans and event lat/lng) and the merge happen only on the founder's OK.

## Scope

1. **Dates.**
   - A member can plan any date from Today to Today + 30 in their own time zone. That makes 31 dates, with one plan per date.
   - The device time zone is sent to the server and rechecked at midnight.
   - A date outside the window is refused.
2. **Choosing the day (D1 A).**
   - Up to 3 chips: Today, Tomorrow, and the next weekend day not already shown.
   - The link "Pick a Date" opens a dialog with a `role=grid` month view, Today to +30.
     - **Planned days:** they get an ink underline.
     - **Legend:** "Underlined Days Have a Plan. You Can Plan Through {Tue, Jan 19}."
     - **Cells:** at least 44×44 at full card width.
     - **Other plans:** the link reads "Pick a Date · N More Planned" when there are plans outside the chips.
3. **The window (D2 C, amended).**
   - **Window chips** are radios in a fieldset. Each shows its times:
     - Morning, 8 AM to 12 PM;
     - Afternoon, 12 PM to 5 PM;
     - Evening, 5 PM to 10 PM;
     - Daytime, 10 AM to 6 PM.
   - **Chip defaults:**
     - On a new date, no chip is chosen.
     - The last-used window is offered, but never one that has already passed today.
     - Editing a select by hand clears the chip.
   - **The selects:**
     - From runs from 6:00 AM to 11:30 PM in 30-minute steps, which is 36 options.
     - Until runs from 6:30 AM to Midnight.
     - Labels read like "12:00 PM Noon" and "12:00 AM Midnight".
   - **The status line:** "{N} Hours · {M} Hours to Plan Around Busy". The second part shows only when there are Busy times.
   - **The Just One Stop switch:** its subline is "One place in this window".
4. **Busy Times (D3 A).**
   - **Entry:** up to 4 Busy times, each a From and Until inside the window, with no overlaps.
   - **In the timeline:** each shows as a flat band:
     - #ECEBEF fill;
     - eyebrow "Busy";
     - meta "Allowing 15 Min Before and After";
     - an Edit link.
   - **The buffer:** 15 minutes on both sides.
   - **Rules:** Busy never counts as a stop and never takes a card row.
   - **Routes:** Route Before Busy and Route After Busy appear only when Busy splits the day. Otherwise there is one Open Route in Google Maps.
5. **The engine.**
   - It builds stops that start at or after From and end by Until.
   - Stops never land inside Busy or its buffer.
   - Visit kinds follow the clock (D6 A):
     - coffee in the morning;
     - lunch from 11:30;
     - dinner from 5 PM;
     - drinks and events in the evening.
   - So an Evening window gives dinner and then a drink or an event.
   - Just One Stop gives one place in the window.
   - A window under 45 minutes, after Busy, has no room: "Not Enough Time for a Stop".
   - A stop that would run past Until gets the help line "Runs Past {6 PM}".
   - Retime keeps to Busy and Until after every edit.
6. **Hours.**
   - Stops are built from the hours for that date: the owner's Holiday Hours (a one-off override) win over the weekly hours, and places marked closed are skipped.
   - Some dates carry a hours line. These are:
     - Dec 24, 25 and 31;
     - Jan 1;
     - US federal holidays (including MLK Day, Jan 18 2027).
   - On those dates, a stop with no hours for that date shows "Hours May Differ {Dec 25} · Check Before You Go".
   - The email repeats the line.
7. **Holidays.**
   - No holiday or Kwanzaa content, markers or greetings anywhere in the planner, card or email.
   - The AI never names a holiday or infers faith from a date. The date list above only adds the hours line.
8. **Your Plans (D5 A).**
   - A list on top of the planner: 5 rows, then "Show N More Plans".
   - Each row shows the date, the times and the stop count.
9. **The card (D4 B), on both homes.**
   - **With a plan:**
     - the eyebrow "Your Next Plan", a heading such as "Saturday, Dec 26", and the meta "10 AM to 6 PM · 5 Stops";
     - two stop rows, then "+3 More Stops", then Open My Plan;
     - up to 2 more-plan rows, which always show times (e.g. "6 to 10 PM · 2 Stops"), each with a chevron and at least 44px tall;
     - Plan Another Day;
     - Hide This Card, with the line "It comes back after {Sat, Dec 26}.";
     - a lock line: "Your plans stay private."
   - **With no plan:**
     - the eyebrow "Plan Your Day";
     - a heading, "This Saturday, Dec 26", that follows the chosen chip;
     - the D1 chip row;
     - Plan This Day;
     - Hide This Card.
10. **Routes.**
    - `/account/plan?date=YYYY-MM-DD` is the planner.
    - `/account/saturday` redirects to `/account/plan`.
    - `/account/saturday/calendar` redirects to `/account/plan/calendar`.
    - The .ics route takes `?date=`.
    - **Busy in the .ics:** included only as "Busy", and only when Include Busy Times is ticked.
11. **Tell Us Your Day** (behind `FEATURE_PLAN_AI`).
    - It gets the date, the window and the Busy times as times only.
    - The allow-list, the rate limits and the fallback stay as built.
12. **The reminder** (Pick 4).
    - **When:** from 6 PM the evening before a planned day, ref `plan:<date>`.
    - **Which plans:** only the first planned day of each week gets an email.
    - **Rules:**
      - opt-in;
      - capped (2 a week);
      - sent once;
      - it outranks other capped alerts except The Edit.
    - **The switch:** "Remind Me the Evening Before My Next Plan".
    - **The email:** a plain-text part, and real `<a>` buttons.
13. **The map** comes in 416, where the Shop's map lives.

## Edge States

Each edge state is a heading plus buttons. Nothing is shown by colour alone.

| State | Heading | Buttons |
|---|---|---|
| No places open in the window | Nothing Open Then Near You | Change Window · Pick Another Day |
| Busy fills the window | No Time Left to Plan | Change Window · Edit Busy Times |
| Room under 45 min | Not Enough Time for a Stop | Change Window |
| Date already planned | You Have a Plan for {Sat, Dec 26} | Open It · Start Over |
| Today's window is over | Today's Window Has Passed | Change Window · Plan Tomorrow |
| No home area | Add Your Area to Plan a Day | Set My Area |
| Hours changed since saving | Hours Changed · Now Opens {11 AM} | Rebuild Around It |
| A saved date is past | That Day Has Passed | Plan Another Day |
| A Busy time overlaps another | Overlaps Your {1:00 to 3:00 PM} Busy Time | Edit Times |
| Until before From | Pick an Until Time After {10:00 AM} | (inline error) |
| Outside the 30 days | Too Far Ahead · Plans Open 30 Days Ahead | none |

## Accessibility (Creative Q4, Verbatim Rules)

- **Busy Times**
  - The fieldset is "Busy Time".
  - A Busy row is named "1:00 PM to 3:00 PM, Busy".
  - Its Remove is named "Remove Busy Time, 1:00 PM to 3:00 PM".
  - After Add, focus goes to the new row's From.
  - After Remove, focus goes to the next row, or to Add Busy Time if there is none.
  - At 4: "4 of 4 Busy Times. Remove One to Add Another."
- **Until errors** are inline, use `aria-invalid`, and move focus to the Until select.
- **The month grid**
  - One tab stop, with roving focus.
  - Keys: arrows, Home and End, Enter and Space, Escape.
  - Days are named in full, e.g. "Saturday, December 26, Planned".
  - Today has `aria-current="date"`, and the chosen day has `aria-selected`.
  - Days outside the window use `aria-disabled` and read "Too Far Ahead" or "Plans Open 30 Days Ahead".
  - The sheet is a dialog.
- **Chips** are radios in a fieldset.
- **Focus and targets:** the two-tone focus ring, and 44px targets.
- **Page language:** `<html lang>` is set.
- **Words, not colour:** every state, every planned day and Busy all carry words.

## Copy (GATE-COMMS Draft)

- **Reminder email**
  - **Subject:** "Tomorrow, {Tue, Dec 29}: {Ember Supper Club} and {1} More Stop".
  - **Heading:** "Your Plan for {Tue, Dec 29} Starts at {6:00 PM}".
  - **From:** The BLACQList.
  - **Each stop:**
    - the time, name, travel and hours;
    - "Check Before You Go";
    - the holiday hours line where it applies.
  - **Busy:** a "Busy" row with times and no label.
  - **Buttons:** Open My Plan, and Open Route in Google Maps.
  - **Footer:** "Travel times are estimates. Your plan stays private."
  - **Off link:** "Turn Off Plan Reminders".
- **Settings switch:** "Remind Me the Evening Before My Next Plan".
- **AI fine print** (unchanged): "Our AI helper drafts from places near you. We don't keep what you type."

## Data (GATE-DATA)

The migration `20270115000000_saturday_plans.sql` is replaced by `20270115000000_day_plans.sql` (same version). The old one was never on prod, and staging had 0 rows.

- **Columns:**
  - `user_id`;
  - `plan_date date`;
  - `start_time`;
  - `end_time` (up to `24:00`);
  - `busy jsonb`, at most 4 entries of `{starts 'HH:MM', ends 'HH:MM'}` (no label field);
  - `travel_mode`;
  - `stops`;
  - `created_at` and `updated_at`.
- **Keys and CHECKs:**
  - PK `(user_id, plan_date)`;
  - `end_time > start_time`;
  - the stop CHECKs as before;
  - no weekday CHECK.
- **Access:**
  - RLS limits members to their own rows.
  - The member UPDATE grant adds `end_time` and `busy`.
  - Saves go update → insert → 23505, never upsert.
- **Renames:**
  - the pref `notification_prefs.saturday_plan` → `day_plan`;
  - the send kind `saturday_plan` → `day_plan`.
- **No `status` column.** Hide This Card is a cookie (`bl_plan_hide`, the date it hides through), so hiding never writes a row and a hidden card is never a plan.
- **Staging (12-20):** the old DOWN, then this migration, in one transaction. Verified: `saturday_plans` gone, RLS on, 4 policies, member UPDATE only on `start_time`, `end_time`, `busy`, `travel_mode`, `stops`, `updated_at`, anon has nothing, `notification_prefs.day_plan` present and `saturday_plan` gone, the send-kind CHECK has `day_plan`, 0 rows.
- **Prod:** the migration runs only on the founder's OK, before the merge.

## Done When

- **Unit tests cover:**
  - **Dates and hours:**
    - the date window: today, +30, +31 refused, and the zone edge;
    - weekday hours and Holiday Hours overrides;
    - the holiday hours line.
  - **The engine:**
    - window presets;
    - busy fitting with the 15-minute buffer;
    - no overlap;
    - Until respected;
    - an Evening template;
    - retime with Busy;
    - split routes;
    - Runs Past Until.
  - **zod refusals:** overlap, Until at or before From, a date outside the window, and more than 4 Busy times.
  - **The reminder:**
    - sent the evening before;
    - the first plan of the week only;
    - precedence over other capped alerts, except The Edit;
    - the plain-text part.
  - **Privacy:** no Busy label field exists anywhere, and the AI gets times only.
- **Migration tests** on scratch Postgres cover the CHECKs, the grants, the refused upsert and DOWN.
- **Tooling and CI:** vitest, tsc and eslint on the changed files; CI green.
- **e2e:** a weekday evening plan; a Saturday with Busy; then save, reload, .ics and route.
- **A Preview walk** at 390 and 1280. Staging `day_plans` goes back to 0 afterwards.
- **Sign-off:** the founder OKs Plan Your Day. The prod migration runs before the merge.

## Carried Over From the Saturday Build (Round 1, 6b7a2407)

These stay as built, with Saturday generalised to the plan date:

- **Where the places come from** (now `lib/account/dayPlanData.ts`):
  - saves (the newest 30);
  - this week's picks;
  - up to 60 places within 10 mi of home;
  - that date's events.
  - All are visitable only. A place with no hours reads "Hours Not Listed · Check Before You Go".
- **The engine pieces** (now `lib/account/dayPlanner.ts`):
  - visit kinds and usual lengths;
  - services left out;
  - events keep their times;
  - the fill order is saved, then picks, then nearby;
  - the nearest place within 20 mi by car or 1.5 mi on foot;
  - never the same place twice.
- **Travel estimate:**
  - Drive: miles × 1.3 at 25 mph, plus 5 minutes to park.
  - Walk: miles × 1.2 at 3 mph.
  - With no coordinates it reads "Travel Time Unknown" and allows 15 minutes.
- **Route:** a Google Maps link, with up to 8 stops per route.
- **Saving checks:** each place is checked against the member's pool or a published visitable listing. The server retimes before it writes.
- **Tell Us Your Day:**
  - PII is stripped from the input;
  - the model sees at most 40 of the member's own places;
  - the JSON answer is allow-listed;
  - limits are 5 a minute and 20 a day;
  - the kill switch, the monthly ceiling and the 20% share all hold;
  - nothing typed is stored;
  - with no key it runs in mock mode.

## As Built

Commit 123063d9 on PR #666 (app, tests, migration), then the e2e and walk kit.

- **Files:**
  - Dates and hours: `lib/account/planDay.ts` (was `saturday.ts`).
  - Engine: `lib/account/dayPlanner.ts` (was `saturdayPlanner.ts`). Pure; times are minutes from midnight in the member's zone, and `1440` is Midnight (stored `24:00`).
  - Reads: `lib/account/dayPlanData.ts`. Save, clear and hide: `lib/actions/account/dayPlan.ts`. The hide cookie: `lib/account/planHide.ts`.
  - Page `app/account/plan/page.tsx` with `components/account/plan/DayPlanner.tsx`; the card `components/account/refresh/member/PlanYourDay.tsx`; the .ics at `/account/plan/calendar?date=` (`&busy=1` adds Busy rows that say only "Busy").
  - `/account/saturday` and `/account/saturday/calendar` redirect (308) to the new routes.
  - Reminder `lib/notify/dayReminder.tsx`; email `DayPlanEmail`, `dayPlanSubject` and `dayPlanText` in `lib/email/templates/habit-alerts.tsx`.
- **The member's zone** is `notification_prefs.timezone`, falling back to the site default. Today, the 30-day window, a date's hours and events, and the reminder hour all use it.
- **The window check** is one function, `scheduleError`, shared by the page (inline errors) and the save action (zod refine), so the two can't disagree.
- **Hours changed:** when a saved stop now starts before its place opens (the owner changed hours after the save), the page shows "Hours Changed · Now Opens {time}" above the plan. Worked out in the data layer (`hoursChanged`), not stored.
- **The AI** (FEATURE_PLAN_AI, off) gets the date, the window and Busy as times only. Busy has no label field anywhere, so there is nothing else to send.
- **First plan of the week:** the reminder reads the member's plans from that week's Monday to tomorrow and sends only when none falls earlier in the week. If a member saves an earlier plan after the reminder for a later one has gone, nothing more is sent. That errs toward fewer emails.
- **Precedence:** the reminder runs first in the alerts job, and anyone it reaches gets no other capped alert that run. The Edit is its own weekly job and isn't capped.
- **Plain text:** `sendEmail` takes an optional `text`, and the reminder sends a plain-text part with the HTML.
- **Preference and kind:** `day_plan` everywhere (`lib/notify/kinds.ts`). The switch reads "Remind Me the Evening Before My Next Plan".
- **Starting From (round 3):**
  - **Where the day starts:**
    - **Your Location** when the browser shares it.
    - Otherwise **Your Area**: their home town (`profiles.home_place_geoid`), else their city centre.
    - Otherwise **Not Set**.
  - **What "from" changes:**
    - which places are read nearby (within 10 miles);
    - which stop comes first (the nearest);
    - the travel to that first stop.
  - **Maps routes** have no origin, so Google Maps already starts from the phone.
  - **Asking:**
    - The browser asks only when they tap **Use My Location**.
    - If they already allowed location for this site, it's used on arrival. This matches Distance From You on a listing.
    - **Stop Using My Location** goes back to their area, and it isn't used again on that tab until they ask.
  - **Privacy:**
    - The point is rounded to 2 decimals (about half a mile).
    - It is kept in an httpOnly cookie, `bl_plan_near`, scoped to `/account/plan`, for 2 hours.
    - It is never written to the database.
    - The AI helper gets miles only, never a point.
    - Files: `lib/account/planNear.ts`, `setPlanNearAction` in `lib/actions/account/dayPlan.ts`, and `components/account/plan/StartFrom.tsx`.
  - **Rebuilding:**
    - When the starting point changes and the plan hasn't been touched or saved, the planner builds the day again and says so to screen readers ("Built again from your location: 4 Stops.").
    - An edited or saved plan is left alone.
  - **The My Account card** still plans from their area. It never asks for location.
