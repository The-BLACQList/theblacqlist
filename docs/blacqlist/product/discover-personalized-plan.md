# The BLACQList: Personalized Discover

**Status:** 441–446 merged 2026-12-22, switch off in production; 447 planned. Written 2026-12-22.
**Source:** `main` at 3a5d1581, read-only, plus counts from the live site on 2026-12-22.
**Goal:** Open Discover on places that fit the person: their city, their interests and what they saved. The full list stays below, in the same order for everyone.
**Flag:** `FEATURE_DISCOVER_FOR_YOU` (`discoverForYou` in `lib/env.ts`), added by 441. Default rule: on in Preview, off in Production until the founder says yes. It does nothing unless `FEATURE_DISCOVER_REFRESH` is also on, because it uses that card and top row.
**Tickets:** 441–447.

---

## Founder Picks (2026-12-22)

Board: https://claude.ai/artifact/AUT17ScizUZJCXctb5QYWa. **Build from Blend 1.**

| # | Area | Pick |
|---|---|---|
| 1 | The page | **Blend 1: For You, Then More.** One mixed For You row with a reason on each card, then one named row on a phone (two on desktop), then All Businesses. |
| 2 | Visitors | **City Rows, No Account Needed.** A visitor picks a city and gets its rows right away. |

**Smaller calls.** These go ahead on their defaults:

| # | Call | Default | Told |
|---|---|---|---|
| 3 | New interests | Add six: Arts & Culture, Agriculture & Sustainability, Home & Living, Healthcare, Books & Publishing, Legal & Financial. The first ten stay. | Yes, on the board |
| 4 | A member changes the city on Discover | It lasts for this visit, the same as for a visitor. Their home city stays as it is; My Account has no way to change one yet (found while building 441). If they have no home city yet, the pick becomes it, and the sheet says so. | In the Preview note |

---

## Where We Start

- A member and a visitor see the same Discover list. Only the bookmarks differ.
- My Account already picks places from saves, looked-at pages, interests and home city, with a reason on each. Discover uses none of it.
- The live site has **779** places. Each of the **13** cities has 40 or more.
- Only **8** places have any saves, so "Popular Near You" would be close to random. It is left out.

These counts will drift; don't put them in tests.

---

## What Each Person Sees

| Person | Above All Businesses |
|---|---|
| New visitor, no city | Pick Your City box |
| Visitor with a city | Place line, In Atlanta, New in Atlanta, one sign-up line |
| New member, no interests or saves | Place line, Tune Your Discover, In Atlanta, New in Atlanta |
| Member with one interest | Place line, Tune Your Discover, For You, New in Atlanta |
| Active member | Place line, For You, More Like {a place they saved}; on desktop also New in Atlanta |
| Member with few matches | Place line, For You filled with online places, In {City} |
| Anyone searching or filtering | Place line only, then the normal results |

---

## The Row Rules

These are the product. 442 turns each one into a test.

1. **Order.** For You comes first, once someone has an interest or a save. Next is More Like {place}, from their newest save that has at least 3 matches. If there isn't one, it is New in {City}, then In {City}.
2. **How many.** Two rows on a phone. Three on desktop, where the third is New in {City} if it isn't already showing. A person with only a city gets two at every size.
3. **Enough places.** A row needs at least 3. Below that, For You widens to online places, and any other row is left out.
4. **No repeats.** A place shows once across the rows. Places they already saved don't show in them. The same place can still appear in All Businesses.
5. **New** means published in the last 30 days.
6. **Reasons.** Every For You card says why it is there: You Like {Interest}, Because You Saved {Place}, Just Added, or Available Online. The first two use My Account's words.
7. **City words.** With only a city, headings and cards name the city. "Near You" and miles show only when the browser has shared a location.
8. **Not for sale.** Plans, Featured and Sponsored never change who is in a row or in what order. A Sponsored place stays labelled in All Businesses, where it can still be first.
9. **Nothing moves while they read.** A save fills the bookmark and changes the rows on the next visit. Back returns them to the same spot with the same rows.
10. **Rows step aside** for a search, a filter, a sort, Near Me, Cue's picks or page 2 and later.

---

## Tickets and Order

| Order | Ticket | Covers | Waits On |
|---|---|---|---|
| 1 | [441 Place Line and City Choice](../tickets/441-discover-place-line.md) | The flag, the city sheet, Use My Location, the visit cookie, policy wording | 440 |
| 2 | [442 The Row Rules](../tickets/442-discover-row-rules.md) | Who gets which rows and why, with tests; no screen change | 441 |
| 3 | [443 The Rows, Loading and the Ranking Note](../tickets/443-discover-rows.md) | The rows on the page, held space, How Ranking Works | 442 |
| 4 | [444 Tune Your Discover and Six New Interests](../tickets/444-discover-tune-interests.md) | Interest chips, Edit, interests first in the category chips | 443 |
| 5 | [445 Visitors](../tickets/445-discover-visitors.md) | Pick Your City box, visitor rows, the sign-up line | 443 |
| 6 | [446 Creators, Events and the Map](../tickets/446-discover-other-tabs-map.md) | One Creators row, city events first, the map opens on their city | 443 |
| Any time before the flip | [447 Places in the Wrong Category](../tickets/447-wrong-category-places.md) | Record stores under Bookstores, a double listing | — |

- One worktree and one PR per ticket. Each merges on the founder's OK, after one Preview of the whole set.
- The flag flips on prod once, after 441–446 are on main, 447 is done and `FEATURE_DISCOVER_REFRESH` is on.
- **How Ranking Works ships in 443,** the same PR as the rows, because that page changes whenever the order does.

---

## Build Rules

**Privacy.**

1. Never guess a location, from an internet address or anything else. Never ask for it when the page opens. Use My Location is a tap.
2. A shared location is rounded in the browser before it is sent, used only to find the nearest of our cities, and never saved.
3. A visitor's city lives in one cookie that ends with the browser session. It holds the city's slug and nothing else.
4. The cookie and the wording that explains it go live together.

**The promise.**

5. All Businesses keeps today's order for everyone, and the flag never changes the list query.
6. The place line never filters All Businesses.

**Speed and stillness.**

7. The list never waits for the rows. The rows load in their own boundary.
8. Decide which rows will show before showing any empty ones, so the held space is the right height. No layout shift once a card is readable.
9. If a row's read fails, that row is left out. The list always shows.

**Look.**

10. Everything in the [refresh plan's](discover-map-refresh-plan.md) Kit and Access rules applies.
11. Row cards are the short version of the refresh card: no cover, so each row is one height. The logo and the status pill stay when a place has them.
12. A 1px #E7E6EB line and 48px (64px desktop) of space set All Businesses apart from the rows.
13. Phone rows scroll sideways by touch. On desktop, anything that scrolls has a back and a next arrow, each with a spoken name.
14. A pressed interest chip shows a tick as well as a color.

**The flag.**

15. With the flag off, every touched page gives the same HTML as main.

---

## Not in This Plan

- The home page, city pages and business pages. They stay as they are.
- My Account's five weekly picks. They stay put from Thursday to Wednesday.
- Re-ordering All Businesses per person.
- Popular rows, until there are enough saves for them to mean something.
- Emails or alerts.

---

## Still Unproven

- **Nobody has used the drawn rows.** Real phone taps, sideways scrolling, keyboard order and screen readers are checked first in 443.
- **How low the full list starts.** Board v6 measured 947 to 1060px down on a 390 phone, 947 to 1119px at 320, and 1063 to 1386px on desktop. 443 measures it on the real page. The All Businesses link jumps past the rows.
- **Thin combinations.** A city can have 40 places and still have few in one interest. 442 counts how often rows widen, on staging.
- **Live wrong-category places.** Staging has some; production has not been checked. 447 checks it, with an OK first.

---

## Inputs

- Board source, frozen versions and checks: `software-agent-bundle/projects/theblacqlist/qa/discover-for-you-2026-12-22/`.
- Brand Studio: `brand-studio-audit.md`, `-v2.md` and `-v5.md` in that folder. The last one checks Blend 1: no blockers, one fix, now in 443.
- Creative Studio: `creative-studio/projects/blacqlist-discover-map/reviews/2026-12-22-discover-for-you-board-v1-critique.md`, section v5.
- Both teams checked Blend 1 and found no blockers. Their notes are on board v6 and in 442, 443 and 444. One choice differs from Creative's first suggestion: when few places are local, For You stays first, as the founder picked, and its online places say so.
