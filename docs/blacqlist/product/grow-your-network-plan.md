# The BLACQList: Grow Your Network

**Status:** Planned. Written 2026-12-22.
**Source:** `main` at 08fd0d30, read-only, plus counts from the live site on 2026-12-22.
**Goal:** Show business owners the other listed businesses that could help them grow: who could supply them, help run the business, carry their goods or team up with them. Each one comes with a reason, and the owner can start a conversation in one tap.
**Flag:** `FEATURE_GROW_NETWORK` (`growNetwork` in `lib/env.ts`), added by 463. Default rule: on in Preview, off in Production until the founder says yes. It needs `FEATURE_ACCOUNT_REFRESH`, because the section sits in the refreshed owner home.
**Tickets:** 462–468.

---

## Founder Picks (2026-12-22)

Board: https://claude.ai/artifact/WZCBCZLpcCUCbuCCpVb8xP (v2, after the Creative and Brand checks). **Build from B, Need Tabs.**

Earlier picks, the same day: only businesses listed on The BLACQList; recommend and introduce, nothing more; all four kinds of partner; Creative and Brand check the board first.

| # | Area | Pick |
|---|---|---|
| 1 | The shape | **B. Need Tabs.** A Grow Your Network section on owner **/account**, after Then, When You Have Time and before Found for You. Four tabs: Supplies, Business Help, Places to Sell, Partners Nearby. See All opens **/account/recommended** on a new For Your Business tab. Not on Business Home. |
| 2 | Places with no owner yet | **Visit Website, Call and Invite Them.** Invite Them gives a note to copy and send. We send nothing. |
| 3 | Who can get an intro | **Every claimed owner.** They can turn intros off. Intros are on to start. |
| 4 | Plans | **All plans, Free included.** |
| 5 | Sellers to businesses | **Add a Sell to Businesses choice.** It sets the Supplier role and asks what they supply. |
| 6 | The Shop | **Seller cards later,** when the Shop opens. Not in these tickets. |

**Smaller calls.** These go ahead on their defaults:

| # | Call | Default | Told |
|---|---|---|---|
| 7 | Today's Open to Partnerships switch | Leave it as it is: public, off to start, shown as a pill and a Discover filter. Intros get their own private setting, **Take Intros From Businesses**, on to start. Open to Partnerships counts as a tie-break in Partners Nearby. Nobody can pay for it. | In the PR note |
| 8 | Sell to Businesses where the category has no Supplier role | Show the choice only where the category allows Supplier (138 of 225 categories). Service pages already show up under Business Help. | In the PR note |
| 9 | Intro limits | 5 intros a day from one page. One open intro between two pages at a time. | On the board |
| 10 | Hide | Hide is for good, for that owner. Undo shows for 10 seconds. | On the board |
| 11 | Stale picks | After 3 visits with no taps on a card, it moves to the back of its tab. | On the board |
| 12 | Saving a partner | It uses the normal save, so the place is in Saved with everything else. | On the board |

---

## Where We Start

- The live site has **779** places. **3** are claimed. **0** have the Supplier role. **57** are growers or makers. **55** offer services to businesses. **664** have a website.
- Owners get the same finds as members: places to visit, picked from saves, views, interests and city. Nothing looks at the owner's own business.
- No business-to-business link exists. Supply lines in The Collective are demo only. Stockists point to chains, not listings.
- Messages can already go **from a page to a page.** `conversations.customer_listing_id` marks the sender's page, and the thread lands in the other owner's Businesses tab (`lib/messaging/rules.ts`, `ownerInboxTab`).
- On staging, the board's matcher found picks for 936 owners: 639 got one tab, 271 two, 17 three, 9 all four. Business Help covers almost everyone. Supplies and Places to Sell are thin until more owners claim and set their role. Rule 3 keeps a thin tab out.

These counts will drift. Don't put them in tests.

---

## The Pick Rules

These are the product. 463 turns each one into a test.

1. **Only listed places.** Published, not on hold, not a job or an event. Never the owner's own pages, never a second page of the same brand.
2. **Four kinds, from one map.** Supplies, Business Help, Places to Sell and Partners Nearby come from a hand-kept map of the owner's subcategory (462). A subcategory belongs to one kind for any one owner.
3. **Enough to show.** A tab needs 2 places. With fewer, the tab is left out. With no tabs, the section is left out. Nothing is padded.
4. **Places to Sell** only for owners who make, grow or supply goods.
5. **Never a rival.** Partners Nearby never shows the owner's own subcategory.
6. **Near first.** Same city first. Supplies may add places that ship nationwide. Business Help may add places that work online or travel to you. Places to Sell and Partners Nearby are same-city only.
7. **Variety.** One place per subcategory first, then a second, so a tab never reads as five insurers.
8. **A reason on every card.** A why of up to 48 characters ("Local Produce for Your Bakes"), then where ("In Atlanta", "Ships Nationwide", "Works Online"). Location comes from the listing. It is never guessed.
9. **Not for sale.** Plans, Featured and Sponsored never change who is picked or the order.
10. **Steady.** The same owner gets the same picks all week. Hidden places never come back. Stale cards move back (call 11).

---

## Tickets and Order

| Order | Ticket | Covers | Waits On |
|---|---|---|---|
| 1 | [462 The Partner Map](../tickets/462-partner-map.md) | Subcategory to the four kinds, the why lines; data only | — |
| 2 | [463 Partner Picks](../tickets/463-partner-picks.md) | The flag, the pure picker and its reads, tests; no screen change | 462 |
| 3 | [464 Grow Your Network on My Account](../tickets/464-grow-network-section.md) | The /account section, the For Your Business tab, Save, Hide, every state | 463 |
| 4 | [465 Sell to Businesses and Take Intros](../tickets/465-sell-to-businesses.md) | The Supplier choice and what they supply; the intro setting | 463 |
| 5 | [466 Let's Talk](../tickets/466-lets-talk-intro.md) | Intros from page to page, the limits, Not Now, Report, Stop Intros | 464, 465 |
| 6 | [467 Get in Touch](../tickets/467-get-in-touch.md) | Visit Website, Call, Invite Them for places with no owner | 464 |
| 7 | [468 Intro Email](../tickets/468-intro-email.md) | One email when an intro arrives, inside the 2-a-week cap | 466, GATE-COMMS |

- One worktree and one PR per ticket. Each merges on the founder's OK, after one Preview of 462–467.
- 464, 465 and 466 each need a production migration before their merge (GATE-DATA).
- Let's Talk needs `FEATURE_MESSAGING` on in production. Until it is, claimed cards show Get in Touch.
- The flag flips on prod once, after 462–467 are on main. 468 follows on its own OK.

---

## Build Rules

**The promise.**

1. Nobody pays to be picked. The section says so, with a How We Pick link.
2. Recommend and introduce only. No ordering, quotes or payments between businesses.

**Privacy and safety.**

3. An intro shows the sender's page, never their personal email or phone.
4. Not Now closes an intro quietly. The sender isn't told.
5. Report and Stop Intros are on every intro. Stop Intros turns the setting off for that page.
6. Invite Them never sends anything from us. The note is copied, and the owner sends it.

**Look.**

7. The signed-in refresh Kit applies: Jost, the card, 44px tap targets, Title Case, "The BLACQList".
8. Phone tabs scroll sideways by touch, with a fade at the edge. Each tab has a spoken name.
9. Save fills the bookmark gold. Hide and Save each show a toast with Undo.
10. Loading holds the space. No layout shift once a card is readable.

**The flag.**

11. With the flag off, every touched page gives the same HTML as main.

---

## Not in This Plan

- Business Home. The section lives on /account only.
- Shop seller cards (pick 6). These come with the Shop, on `staging/shop`.
- Places that aren't listed with us.
- Ordering, quotes, payments, contracts or reviews between businesses. The Collective's supply lines stay demo.
- A public "who works with whom" page.

---

## Still Unproven

- **Thin tabs.** Supplies and Places to Sell need owners to set their role. 465 makes that easy. 463 counts on staging how often each tab shows.
- **Whether owners reply.** Only 3 places are claimed today. Watch intros sent against replies for the first month after the flip.
- **The why lines** for subcategories the board didn't draw. 462 writes them all, and Creative reads the list before 464 merges.
