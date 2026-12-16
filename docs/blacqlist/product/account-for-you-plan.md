# The BLACQList: My Account, Round 2 (Picked for You, in Large Cards)

**Status:** Planned, not built. Written 2026-12-16.
**Source:** `main` at 092929ec, read-only.
**Goal:** Turn a member's My Account into a personal page that's worth opening every week. It should look modern, use large photo cards, and lead with the member, not the city's events.
**Follows:** `account-home-plan.md` (H1–H8, tickets 378–384, all live).

---

## Where We Start

- **The founder reviewed prod /account on 2026-12-16:**
  - "still dry, not really well laid out or well designed"
  - "I don't like having the events at the top, as they're not so personal for the user"
- **What a typical member sees today:**
  - A black greeting band.
  - "A quiet week in Atlanta" as the lead block.
  - One resume row and an empty Recently Saved.
  - A stats line, two lists of link rows, and The Collective's empty ring.
  - Almost no images.
- **Most accounts are new:** 0 saves, no interests. So the lead block must be personal even with nothing saved.

---

## The Visual Workshop and the Founder's Picks (2026-12-16)

- **Workshop:** https://claude.ai/artifact/TEQgeEpuGkTaZFA8zbhQ5K
  - Three directions: A Bento For You, B Magazine Rows, C Your Places First.
  - Each shown for a new and an active member, on desktop and phone.
- **Picks:**
  1. **Direction B, Magazine Rows:** a full-width Your Pick This Week cover, then swipe rows.
  2. **Wide** (landscape) cards.
  3. **Add Pick Up Where You Left Off** (recently viewed).
  4. A **light greeting with summary chips**: the black band goes.
  5. **This Week Near You low** on the page.
  6. **Tune Your Picks** shows **until the member has 3 interests**.
  7. Keep the generic pick reasons ("New in Atlanta", "Popular in Atlanta", "Featured This Week") next to the personal ones.

---

## What Brings Them Back

- **New picks every Thursday:** five places, each with its reason, fixed for the week.
- **Live news on their places:** each saved place shows a New Post, Deal Live or Event label.
- **One tap to make it better:** hearts on every card, and interest chips for new members.
- **Still true:** no feed, streaks, points or badges. Lists stay private.

---

## The Page (members, with the flag on)

1. **Greeting:** a light "Good Morning, {Name}." with the date and city.
   - Up to 3 chips that jump to sections, built from the member's own data, e.g. "3 Updates From Your Places · 5 New Picks This Week".
2. **Your Pick This Week:** a full-width cover, with its reason, Save and View Page.
3. **More Picks for You:** a swipe row of 4 wide cards, each with a reason chip and a heart, under "New Picks Every Thursday".
4. **Tune Your Picks:** interest chips that save on tap. Shown while the member has fewer than 3 interests.
5. **Your Places, Updated:** saved places with news first, each with its live label.
   - With no saves, a "Start Your List" card shows instead.
6. **Pick Up Where You Left Off:** recently viewed places, each with a thumbnail and Save.
7. **Because You Looked at {X}:** similar places. Hidden when there are none.
8. **This Week Near You:** a row of event cards. A quiet one-line note when nothing is on.
9. **Your Account:** a tile grid, plus the Claim Your Page tile.
10. **Footer:** Settings, Notifications, Sign Out.

**Owners** keep today's page.

---

## Pick Reasons (strongest first; one per card)

| Reason | Source |
|---|---|
| Because You Saved {X} | same category as a saved business |
| Because You Looked at {X} | category of a recently viewed business (`analytics_events`) |
| You Like {Interest} | interest → categories (`recommendCategoryIds`) |
| New in {City} | published in the last 14 days in the home city |
| Popular in {City} | most saved in the home city |
| Featured This Week | `featured_awards` |

- **Fixed for the week:** seeded by member and ISO week (`seededIndex`).
- **Never:** a saved place, or the same business twice.
- **Topped up with generic reasons**, so a new member still gets 5 picks.

---

## Tickets (one PR each, founder OK per PR)

All five sit behind the new flag `FEATURE_ACCOUNT_FOR_YOU`, which stays closed until the founder says yes. `FEATURE_ACCOUNT_HOME` is already on in prod, so it can't gate this work.

| Ticket | What |
|---|---|
| 385 | Picks engine: `lib/account/picks.ts` (pure) and `picksData.ts` (soft-failing read), with unit tests |
| 386 | Large cards: cover, wide card, swipe row, Save hearts; wires in Your Pick This Week and More Picks |
| 387 | Tune Your Picks chips and a `setInterests` server action |
| 388 | Your Places, Updated: live labels from Since You Last Came, news first, Start Your List |
| 389 | Greeting with chips, Pick Up Where You Left Off, Because You Looked at, This Week Near You low, tiles, final order, e2e |

**After 389:**
1. The flag goes on in Vercel Preview only.
2. The founder sees a new and an active member on the preview.
3. Prod flips on the founder's OK.

---

## Checks

- **Every PR:**
  - tsc
  - eslint on the changed files
  - the full vitest run (including the title-case guard)
  - CI green
- **e2e (389):**
  - the block order;
  - picks for a member with no saves;
  - Tune hides at 3 interests;
  - the owner page is unchanged;
  - the flag off gives today's page.
- **After the flip:**
  - smoke-test /account;
  - check Sentry and the Vercel logs.
