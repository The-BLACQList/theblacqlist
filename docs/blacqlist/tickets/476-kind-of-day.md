# 476: Quick Plan and Pick a Kind of Day

**Founder, 23 Dec 2026:** "I like the current functions as a quick planning options. I'd also like a planning option that asks the user what kind of day they'd like to have, with the option to quick plan based on what we already know they like." Picked Two Buttons, Two Taps and Six + Self-Care, and added "a Date/Romantic Day or Night".

## What changed

**My Account card:** Quick Plan (main button) and Pick a Kind of Day. The line below says what Quick Plan starts with: saves, picks and interests, or places near you when there are none.

**Pick a Kind of Day:** two taps, no typing and no AI. First the kind, then the pace: Easy (up to 3 stops) or Full (up to 6). A date also asks Day or Night on the second screen, with Night chosen.

| Kind | Leads with | Times |
|---|---|---|
| Good Food | Coffee, lunch, something sweet | Daytime |
| Shop Around | Shops, up to 4 | Daytime |
| Art & Culture | Museums, galleries, theater | Daytime |
| Get Moving | One fitness, yoga or dance stop | Daytime |
| Slow Day | Coffee, a bookstore, a treat | Daytime |
| Night Out | Dinner, then drinks or a show | Evening |
| Date Day or Night | Day: a museum, gallery or bookstore, and lunch. Night: dinner, then a show or drinks | Daytime or evening |
| Self-Care | One salon, barber, nail, skincare or massage stop | Daytime |

- Times the member already chose are kept.
- A kind shows only when the area can fill it on that date: the planner itself makes at least 2 stops, one of them what the day is about. If none can, the page says so and offers Quick Plan.
- A date always has a sit-down restaurant, never a food truck. Listings don't say how romantic a place is, so the page doesn't either, and nothing assumes who the date is with.
- Self-Care has one appointment, never medical or therapy. It says "Book Ahead" on the plan, in the reminder email and in the calendar entry. Appointment places stay out of Quick Plan and the other kinds.
- A listed event that suits the kind can be used. Vigils and memorials never are.
- The kind isn't saved. Build My Day Again keeps it until the page is closed.

**Quick Plan** now ranks nearby places in a member's interests above other nearby places, with "Because You Chose …" as the reason.

**Also:** a theater or venue with no listed event says "Check What's On". The planner now also keeps the nearest few of each sort of place, so 60 nearby restaurants can't crowd out the only museum.

No database change and no new flag. The account flags are on in production, so it is live on merge.

## Checks

- Tests: `plan-kind-of-day-476` (new), plus the existing planner, card, email and calendar tests.
- Live listings, read only: Atlanta, Washington, Chicago and Houston can fill all eight kinds, a date by day and by night. Savage, MD gets three kinds, Fort Worth two and Cedar Hill, TX one. Birmingham and Savannah have no mapped listings, so the page asks for an area or saved places, as before.
- Walked on staging data at 320, 390, 1024 and 1440, by mouse and by keyboard: every kind at both paces, a date by night and by day, Back, Build My Day Again, Start Over, save and reopen, and a date that already has a plan. Test data was put back.

## Good to know

- With no area set, a day uses the member's saves and picks only, as before. A kind of day then stays in the city where their saves are, or takes the city that fills it best when they have none.
- On evenings, Easy and Full often come out the same. There are few evening places.
- Opening hours are missing on most listings, so stops still say "Hours Not Listed" and never "open now".
