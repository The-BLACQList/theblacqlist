# The BLACQList Habit Plan

**Status:** Planning, not built. Written 2026-12-12.
**Source:** A 30-idea strategy paper the founder shared ("Building a Habit, Not Just a Directory"), checked against `main` at 792a0ed3 (live since D0, 2026-12-08) and `staging/shop` (not live).
**Goal:** Make The BLACQList something shoppers check before they spend, and something owners check as part of running their business.

---

## Founder Calls (2026-12-12)

- **Existing rules stay firm.** Ideas that break any of these go to Forsake:
  - no community boards
  - no social feed or follower graph
  - saved lists stay private
  - no gamification
  - B2B tools stay out of scope (`platform-scope.md`)
- **Reminders are now allowed:**
  - a weekly opt-in email
  - opt-in moment-of-need emails, capped
  - phone push through a PWA

  This replaces the "no weekly digest" line in ticket 165.
- **Both sides together.** Shoppers and owners, with priority on the loops that connect them.

---

## How Close We Are

| Today | Count | Ideas |
|---|---|---|
| **Have** (we already do it our way) | 4 | 3 My BLACQList · 4 Collective Footprint · 19 Open Now · 26 Impact Feedback |
| **Partial** | 16 | 2, 5, 6, 7, 9, 11, 12, 13, 14, 15, 20, 25, 27, 28, 29, 30 |
| **None** | 10 | 1, 8, 10, 16, 17, 18, 21, 22, 23, 24 |

**The biggest gap:** nothing brings people back. Every email we send today is transactional (claim approved, receipt counted). There's no digest, no push and no reminders. Most ideas in the paper depend on that missing piece, so it comes first.

---

## Scorecard

Verdicts:
- **Keep:** we already do it our way. Leave it alone or polish it.
- **Extend:** the base exists, so build on it.
- **Build:** new work.
- **Fold:** it becomes part of another item.
- **Forsake:** we drop it.

A ★ in the Today column means we already do it, in our own way.

| # | Idea | Today | What We Already Do | Verdict |
|---|---|---|---|---|
| 1 | Weekly Edit | None | Pieces only: Resend email, `/account/recommended`, BLACQLight, Guides, Collections, FreshFinds | **Build** as a weekly opt-in email for both sides |
| 2 | Everyday Shopping Assistant | Partial | Cue Shop My List (218, `staging/shop`): paste a list of up to 30 lines, get Black-owned matches grouped by where you buy | **Extend**: ship with the Shop, then add pasted links (D1) and photo lists |
| 3 | My BLACQList | ★ Have | Named private Saved Lists (`/account/saved`), Recommended, Shopping Lists (219, `staging/shop`) | **Keep**, private. Saved-list updates feed the Weekly Edit |
| 4 | Collective Footprint | ★ Have | `/account/spending`, receipts, "your line" on The Collective (298, 320) | **Keep**. Add a footprint line to the weekly email |
| 5 | Weekend Planner | Partial | `/events`, Discover Events tab, add-to-calendar (`.ics`) | **Fold** into the Weekly Edit as "This Weekend". Cue itineraries stay V3 |
| 6 | Drops | Partial | FreshFinds, Shop New Arrivals, Happening Now posts, deals, the 219 "Since" line | **Extend**: "New Since You Last Looked" plus back-in-stock alerts |
| 7 | Ask BLACQ | Partial | Cue on every page. Memory lasts for the browser tab only (`sessionStorage`) | **Extend later**: saved Cue threads for signed-in users (D4) |
| 8 | Community Request Board | None | Suggest a Business and Suggest a Brand go to admin only | **Forsake** (no community boards) |
| 9 | Neighborhood Pulse | Partial | City pages with the Happening Now strip, the Map, Collective Latest | **Keep** as is. No feed, by rule |
| 10 | Passport | None | Nothing (288 dropped stamps) | **Forsake** (no gamification) |
| 11 | Business Growth OS | Partial | Business Home: Needs You, 30-day snapshot, Finish Your Page, share card, Owner Cue | **Extend**: the top owner bet |
| 12 | Opportunity Exchange | Partial | Jobs (off at launch), Events (Growth), sponsor inquiry | **Forsake** the B2B parts. Jobs stays off (founder, 2026-11-27) |
| 13 | Business Matchmaker | Partial | Open to Partnerships switch and filter, business levels, stockists (213, `staging/shop`) | **Forsake** as written. Partner picks and intros, with no ordering, are now planned in [`grow-your-network-plan.md`](grow-your-network-plan.md) (founder, 2026-12-22) |
| 14 | Demand Intelligence | Partial | Zero-result search log and search analytics, admin only | **Later**: category level, banded, held when the numbers are small (D3) |
| 15 | Replenishment Center | Partial | 219: Shop This List Again, Reorder a Saved List, "Weekly · day" label | **Extend**: opt-in reorder reminder tied to the list's repeat label |
| 16 | Circles | None | Nothing | **Forsake** (no follower graph or social) |
| 17 | Collaborative Collections | None | Collections are admin-made. Lists are private | **Forsake** (lists stay private) |
| 18 | Founder Workroom | None | Owner Cue help | **Forsake** (needs staffing; low fit) |
| 19 | Open Now, Available Now | ★ Have | Open Now filter and badge, special and holiday hours. Booking requests (Premium, flag off) | **Keep** |
| 20 | State of The Collective | Partial | Live `/flow-map`, methodology, public CSV and summary API, held until 5 receipts | **Fold**: monthly recap in the Weekly Edit, using the same thresholds |
| 21 | Check Black First | None | Web manifest only, no service worker. Cue strips links | **Build** with the PWA: install, share target, pasted links (D1) |
| 22 | 30-Second Business Check-In | None | Nothing | **Fold** into 11 as "One Thing Today", without a mood survey |
| 23 | One-Business Ritual | None | Weekly earned Featured pick (business side) | **Fold**: "One Business to Know" in the Weekly Edit, with no 0/1 counter |
| 24 | Decision-Moment Prompts | None | Transactional email only | **Build**: opt-in, capped moment-of-need email and push |
| 25 | 3-Minute Growth Sprint | Partial | Finish Your Page, Strength Meter, photo tips (310–312) | **Fold** into 11 as one rotating suggestion. No timers or scores |
| 26 | Immediate Evidence of Impact | ★ Have | "Your Spend Is Counted", share card, Make the Connection | **Keep**. Add owner lines only where the number is real |
| 27 | Choose Your Own Ritual | Partial | One switch, for receipt emails | **Build** a full Notifications settings page (comes before any reminder) |
| 28 | Progressive Commitment | Partial | Onboarding asks role, city and interests. Site tour. Claim and Add Business ladder | **Extend**: use the interests and home city (today they only show as chips) |
| 29 | Unfinished Intent | Partial | Recently Viewed, QuickStart draft, Save Bar, signed-out list | **Extend**: "Pick Up Where You Left Off" cards for shoppers and owners |
| 30 | Reciprocal Opportunity Loop | Partial | One-to-one messaging (the customer starts it), booking requests | **Forsake** the broadcast; keep one-to-one. A "business replied" email needs D2 |

### Forsake (8)
8 Request Board · 10 Passport · 12 Opportunity Exchange (B2B parts) · 13 Matchmaker (as written) · 16 Circles · 17 Collaborative Collections · 18 Founder Workroom · 30 Reciprocal Loop (broadcast)

**Why:** each breaks a firm rule or needs people to staff it. Their useful parts survive elsewhere:
- one-to-one messaging stays
- partnership filters stay
- B2B links wait for Collective phase 2

---

## What Fits Us Best

The strongest ideas build on what we already run:
- Cue
- Saved Lists
- The Collective
- Business Home
- the 219 "Since" diff
- Resend email and cron jobs

They also keep to the rules:
- calm, with no feed
- private lists
- aggregate numbers only, held when small
- never "verified"

---

## Five Bets With the Most Impact

### 1. Reminders and the Weekly Edit
Covers ideas 27 and 1, with 5, 20 and 23 folded in.
- **First:** a Notifications settings page. Every reminder needs it.
- **Then:** one weekly opt-in email.
- **Shoppers get:**
  - New Since You Last Looked
  - This Weekend near their city
  - One Business to Know
  - their footprint line
  - a monthly Collective recap
- **Owners get:**
  - views and saves
  - their Needs You count
  - one suggestion
- **Reuse:**
  - `sendEmail`
  - `/admin/email-preview`
  - the cron pattern (`lib/cron/auth.ts`)
  - E1's consent and unsubscribe lines
  - earned Featured scoring (`lib/featured/award.ts`)
- **Comms gate:** goes through GATE-COMMS (opt-in, capped).

### 2. Shop My List, Saved Lists and Reorder
Covers ideas 2, 15 and 3.
- **Why it matters:** this is the strongest "part of how I shop" loop, and it's already built on `staging/shop` (218, 219).
- **Ships:** with the Shop.
- **Adds:** an opt-in reorder reminder tied to each list's repeat label.

### 3. Business Home as a Weekly Routine
Covers ideas 11, 22, 25, and 29 on the owner side.
- **One Thing Today** at the top of Needs You.
- **Rotating suggestions** from `pageChecklist`, photo tips and stale posts.
- **A stale-draft reminder.**
- **Tone:** "Here's one thing that could help." No scores, no shaming.

### 4. New Since You Last Looked and Moment-of-Need Alerts
Covers ideas 6 and 24.
- **Reuse:** `lib/marketplace/savedLists/since.ts` (`staging/shop`).
- **Alerts:**
  - a new match on a saved list
  - back in stock
  - a new post from a saved business
- **Shown:** on the page, by email, and by push.

### 5. Check Black First
Covers idea 21.
- **PWA:** service worker, install prompt, push, and an Android share target ("Share to The BLACQList").
- **Cue:** reads pasted product links (D1).
- **Marketing:** "Check Black First" becomes a line Marketing can use.

### Quick Wins
- **Use onboarding answers:** today interests and home city only show as chips on the empty Saved page, even though onboarding promises "We'll personalize your experience." Use them on Home and in Recommended (28).
- **Resume card:** add "Pick Up Where You Left Off" to the account home (29).
- **Measure habits:** add a Weekly Meaningfully Active Users line to `pnpm ops:kpis` (236), counting meaningful `analytics_events` (save, receipt, message, list use; not page views).

---

## Suggested Order

| Phase | Work |
|---|---|
| **1. Foundation** | Notifications page and preferences table · use interests and city · Pick Up Where You Left Off · WMAU in the KPI script |
| **2. Weekly Rhythm** | Shopper Weekly Edit · owner weekly note · One Thing Today |
| **3. Moment of Need** | Ship 218 and 219 with the Shop · New Since You Last Looked · back-in-stock and reorder emails |
| **4. Phone** | PWA: service worker, push, share target · pasted links (if D1 is yes) |
| **Later** | Owner Demand Intelligence (D3) · saved Cue threads (D4) |

Ticket numbers are given when work is picked up.

---

## Decisions Still Open

| # | Question | Today |
|---|---|---|
| **D1** | Can Cue read a pasted product link? | `stripLinks` removes links (`lib/ai/cue/prompt.ts`) |
| **D2** | Can we send an opt-in "A Business Replied" email? | `platform-scope.md`: no email or realtime alerts for messages |
| **D3** | Can owners see demand data at category level, banded and held when small? | Search terms are service_role only (306) |
| **D4** | Can Cue remember threads for signed-in users? | AI rule: user_id is never passed |
| **D5** | Which day does the weekly email go out, and what's the weekly cap on alerts? | No reminders exist yet |

---

## How We'll Know It's Working

- **North star:** Weekly Meaningfully Active Users. A person counts if they took at least one meaningful action that week, so opening the site or an email doesn't count.
- **Habit signal:** the share of those people active on two or more days a week.
- **Health checks:**
  - unsubscribe and opt-out rates
  - the share of people who come back without a reminder
- **Targets:** set them after the first month of data, not before.
