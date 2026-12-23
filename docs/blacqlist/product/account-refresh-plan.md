# The BLACQList: My Account, Round 3 (C for Members, Blend 1 for Owners)

**Status:** Planned, not built. Written 2026-12-19.
**Source:** `main` at 7c91608e and `staging/shop` at 67cd6a26, read-only.
**Goal:** Make My Account feel personal, less flat, and part of the same family as the Shop, with habits built on behavioral science. It covers members, owners, sellers and the Shop parts.
**Follows:** `account-for-you-plan.md` (round 2, tickets 385–389, live in prod behind `FEATURE_ACCOUNT_FOR_YOU`).

---

## Where We Start

- **The founder's review on 2026-12-19:**
  - **What's off:** not personal enough, still flat or dry, and it doesn't match the Shop. The page should also build habits using behavioral science.
  - **Scope:** members, owners and the Shop parts. The look plus new blocks.
  - **Benchmarks:** Shop App, Pinterest, Spotify Home.
  - **Gamification:** open to explore.
- **Members** get the round 2 For You page (B Magazine Rows).
- **Owners still get the old page:**
  - a dark "Welcome Back" band with member stats;
  - Pick Up Where You Left Off, the Weekly Edit offer, The Collective, Recently Saved and the activity rows;
  - the business itself, as a single Business Home row, second to last on the page.
- **Sellers** (`staging/shop`) see nothing about the Shop on /account beyond My Stores and a nav badge. To Ship, sales and payouts live only on `/dashboard/shop`.

---

## The Workshop and the Founder's Picks (2026-12-19)

- **Workshop:** https://claude.ai/artifact/Q1TEJEJaPuz1Rhbdr3W7Df
  - Directions: A Made for You, B Your Mosaic, C Your Circle.
  - Then three blends, a habit mechanics board, and the before shots.
  - Each was shown for new members, active members, owners and sellers, in three photo modes (Filled, Thin, No Photos or Map), on phone and desktop.
- **Inputs:**
  - Creative: a critique and an accessibility review, items R01–R16 and Y01–Y18.
  - A Brand Studio audit.
  - A behavioral-science brief.
  - All of these are in `software-agent-bundle/projects/theblacqlist/account-workshop-2026-12-19/`.
- **Picks:**
  1. **Members: C's content.** Found for You leads, then Your Places, Updated; More Finds with a reason on each card; and a list of finds that ends.
  2. **Owners and sellers: Blend 1, "A's Order, C's Cards":**
     - sellers get the dark To Ship card first;
     - then a cover card holding One Thing Today and This Week vs Last;
     - then a short list that ends;
     - then the owner's own member half.
  3. **Habits: G0, G1, O1, O2.**
     - **G0, Rhythm Only:** Thursday finds that name the next date, and lists that end.
     - **G1, Private Progress:** Your {Month}, a private record of picks you tried, stamped when you tap Been There.
     - **O1, Finish Your Page, Pre-Credited:** the page checklist starts with what signing up already did.
     - **O2, This Week vs Last:** owners see this week's numbers next to last week's.
  4. **Not picked:** G2 weekly streak, G3 milestone stamps, O3 owner stamps.
- **Creative's recheck of Blend 1** is still running. Its "blocks the build" items get added to the tickets before each one is built. No ticket here is marked as matching Creative's direction until those notes arrive.

---

## What Brings Them Back

- **Thursday:**
  - New finds, each with a reason.
  - The page always names the next drop ("New on Thursdays. Next on Dec 24.").
  - Lists end ("That's everything new this week."), never an endless scroll.
- **Your Places, Updated:** news only from places the member saved, capped, with an end card.
- **Your {Month}:** the month's picks, with the ones tried stamped.
  - It closes quietly on the 1st, and untried picks drop out.
  - No bar, no percentage, no denominator.
- **Owners:**
  - one thing to do today;
  - the week compared with last;
  - a page checklist that never reads 0%.
- **Still true:**
  - nothing public, no leaderboards, no feed or follower graph;
  - lists stay private;
  - no shame copy;
  - The Collective stays out;
  - every mechanic has an off switch;
  - alerts at most 2 a week, with the Weekly Edit on Thursday morning.

---

## The Page, Members (with the new flag on)

1. **Greeting:** light, with one line from the member's own data, e.g. "3 New From Your Places · Picks Refresh Thursday."
2. **On Its Way** (Shop, `staging/shop`): one line when an order has shipped. When nothing is on the way, the line isn't there.
3. **Found for You:** one large find.
   - The reason is the headline, at 22px.
   - With no photo, the find is set in type (DR-011): the reason, the name once, one fact, no overlay.
   - On desktop, Your Places, Updated sits beside it as a stack. On phone it comes next as a row with an end card.
4. **More Finds:** 4 cards, each with a reason line and one fact (distance, or Ships to {City}).
   - Headed "New on Thursdays. Next on {Date}.", and ends with "That's everything new this week."
5. **Pick Up Where You Left Off:** squares.
6. **Your {Month} (G1):** private. Hidden by Hide Progress and Stamps.
7. **Plan Your Day:** a card and a planner page, /account/plan (founder 12-20; /account/saturday redirects).
   - Any date from Today to +30, one plan per date. A From–Until window (Morning, Afternoon, Evening or Daytime chips, or your own times), up to 4 Busy times with 15 minutes allowed either side, and a Just One Stop switch. Times, travel estimates (Drive or Walk) and that date's hours. Then edit, save, Open Route in Google Maps and Add to Calendar.
   - The card shows Your Next Plan plus up to 2 more, otherwise This Saturday with the date chips.
   - Tell Us Your Day: an AI box behind FEATURE_PLAN_AI. It picks from the member's own places; our planner builds the times.
   - Private plans. One reminder the evening before the first plan of each week, which counts toward the alert cap. See [414](../tickets/414-plan-your-day.md).
8. **This Week Near You:** events and deals.
9. **Your Account rows:** Saved Places, Saved Lists (Private), Orders, Reviews, Receipts, Settings.

**New members** see a different page:
- the greeting "Let's find your places.";
- one setup card, city first;
- Found This Week, the Shop's own pick, labelled as ours, not "for you" (`staging/shop`);
- A Few Places to Start, which lists only shops that ship anywhere and never names a city;
- the rows.
- G1 starts after the first Thursday.

---

## The Page, Owners and Sellers (Blend 1)

1. **Greeting:** one line from their data, e.g. "1 review to answer. Your page had a good week." or "2 orders to ship."
2. **Sellers only: To Ship** (`staging/shop`).
   - The page's one dark card.
   - Each order to ship gets the product photo, name, price and where it's going, plus Mark Shipped.
   - Shows the soonest ship-by date.
3. **The cover card:**
   - **Photo slot:** the page's cover photo. With no cover, the slot becomes O1: "Your Page · {done} of {total} Done", the bar, and Add a Cover Photo (a link to the Photos card).
   - **One Thing Today:** one item, with why, a button and Why This Tip?.
   - **This Week vs Last (O2):** three numbers (see Numbers by Plan).
4. **Then, When You Have Time:**
   - Needs You items that aren't One Thing Today.
   - Your Page: every item left on the page's Page Strength list, each a link to the card it is filled in (founder, 12-19: "I don't want to have to guess what else is left").
   - Sellers get Finish Shop Setup while it's unfinished.
   - It ends with "That's everything for today." and a Business Home link.
5. **The owner's member half:** Found for You, then More Finds, as for members.
6. **Your Account rows,** with Business Home ("1 Page" or "1 Page · Shop Open").

### Numbers by Plan (O2)

The plan rules in `lib/stripe/features.ts` don't change. The Free plan has no analytics reads today (`analyticsHistoryDays: 0`), and week-on-week comparison is a Growth feature (`analytics_advanced`).

| Plan | Numbers |
|---|---|
| Free | New Reviews this week vs last, Posts This Month vs last month |
| Starter | Page Views this week, plus the two above |
| Growth, Premium | Page Views this week vs last, plus the two above |
| Seller (any selling plan) | Sales This Week vs last ($ and orders), Page Views, Next Payout |

- **Guards:** no red numbers, and no "down". A slow week says what to try next.
- **Off switch:** Weekly Snapshot. The numbers stay on Business Home.
- **Founder decision, 2026-12-19:** Free owners do not see their page views on My Account. Free gets reviews and posts only.

---

## Habit Rules (from the board)

| Code | What | Guard | Off Switch |
|---|---|---|---|
| G0 | Thursday drop that names the next date; lists that end | Never "0 New"; fall back to This Week Near You | Settings, Alerts: the Weekly Edit and the Friday reminder each turn off |
| G1 | Your {Month}: picks, stamped on Been There | Private; plain counts; closes quietly on the 1st; untried picks drop out | Hide Progress and Stamps, in Settings, Privacy |
| O1 | The plan-aware Page Strength list, every item linked to its edit card (12-19); what sign-up filled counts as done | At 8 of 8, offer the next real goal (a first post), not another bar; DR-010 bars | Hide Setup Checklist, in Business Home |
| O2 | This Week vs Last | No red numbers; slow week says what to try | Weekly Snapshot, in Business Settings, Alerts |

**Bars (DR-010):** ink #08080A on a #DDDCE2 track with a 1px #8A8890 inset outline, with the value in words. Never gold on light.

---

## Tickets (one PR each, founder OK per PR)

- **New flag:** all main tickets sit behind `FEATURE_ACCOUNT_REFRESH`.
  - It's on in Preview by default and off in Production.
  - `FEATURE_ACCOUNT_FOR_YOU` is live, so it can't gate this work.
- **Shop tickets** go to `staging/shop`, after main is merged into `staging/shop` with a merge commit (never squash).

| Ticket | Branch | What | Gates |
|---|---|---|---|
| 408 | main | The flag, and the shared look pieces: one radius family, the 12px floor, `ProgressBar` (DR-010), type-led find (DR-011), scrims | none |
| 409 | main | Members, C: Found for You hero, Your Places beside it, More Finds with reasons and the next Thursday date, lists that end, Your Account rows | none |
| 410 | main | New members, C: one setup card, city first; A Few Places to Start (ships anywhere only, no city names) | none |
| 411 | main | Owner reads: O1 linked page to-dos, O2 week vs last by plan, One Thing Today on /account | none |
| 412 | main | The owner page, Blend 1: greeting, cover card, Then, When You Have Time, member half | none |
| 413 | main | G1 Your {Month}: Been There, the private record, Hide Progress and Stamps | GATE-DATA (new table and a profile column) |
| 414 | main | Plan Your Day: any date to +30, a window plus Busy times, card, planner page, Tell Us Your Day, an evening-before reminder | GATE-DATA (day_plans), GATE-COMMS (reminder copy) |
| 415 | staging/shop | Sellers: the To Ship card with product photos, sales vs last week, Next Payout, Finish Shop Setup row | none |
| 416 | staging/shop | Members in the Shop: On Its Way line, Found This Week for new members, Orders row, Plan Your Day map | none |

**Order:** 408 → 409 → 410 → 411 → 412 → 413 → 414. Then sync main into `staging/shop`, then 415 → 416.

**After the build:**
1. A Preview walk: new and active members, an owner, and a seller, in all three photo modes, on phone and desktop.
2. Creative rechecks the built pages.
3. The prod flag flips on the founder's OK. Each migration goes to prod on GATE-DATA.

**Not in this round:**
- The January Year of Finds recap (part of G1 on the board): a later ticket.
- G2, G3 and O3.

**Changed on 23 Dec 2026 (founder):**
- 473: suggestions fill from the home city first; other cities only when it runs out.
- 474: member order is "Find, Then Go": finds, Your Interests, Pick Up, This Week Near You, Plan Your Day, Your Month, Your Account. This replaces Your Month above More Finds. Places with no photo are short text cards.
- 476: Plan Your Day has two ways in. Quick Plan builds from saves, picks and interests. Pick a Kind of Day asks the kind, then the pace. Eight kinds, each shown only where the area can fill it.

---

## Checks

- **Every PR:**
  - tsc (`--incremental false`);
  - eslint on the changed files;
  - the full vitest run, including the title-case guard;
  - CI green.
- **No text under 12px** on the account pages, checked in the Preview walk.
- **The flag off gives today's pages** for members and owners.
- **After the flip:** smoke-test /account, then check Sentry and the Vercel logs.
