# The BLACQList: A Habit-Forming My Account for Shoppers

**Status:** Planned, not built. Written 2026-12-16.
**Source:** `main` at e3016196 and `staging/shop` at 6259f933, both read-only.
**Goal:** Give shoppers who don't own a business a reason to open My Account every week. The page should be inviting and personal, help them every time they visit, and plan their week for them.

---

## Where We Start

- **My Account only looks backward today.**
  - It shows lifetime stats, the last 3 saves, and Activity and Contributions rows.
  - Nothing on it depends on the date.
- **Members see two claim prompts:** the inline card and the one in the side menu.
- **Home city is saved at onboarding but never read.**
  - Prod: 1 of 13 accounts has interests, 0 have a city.
  - The cause: `city_id` is set only when the place name exactly matches an active city.
- **Most of the habit work is already built on `staging/shop`** (tickets 361–369, behind `FEATURE_HABITS`). It was set to ship with the Shop.

---

## Founder Picks (2026-12-16)

1. Bring the non-Shop parts of 361–369 to prod now.
2. **This Week Near You** leads the page, in large cards.
3. **Since You Last Came** sits under it.
4. Reorder the page so the forward-looking blocks come first.

Not picked: a new per-member return-visit measure. The weekly-meaningful-users (WMAU) line comes along with the port.

**Firm rules still hold:**
- No feed, no boards, no gamification.
- Lists stay private.
- Alert emails are capped at 2 a week.
- The Weekly Edit goes out Thursday, around 8am local.

---

## The New Page (Members Only)

Owners keep today's order.

| # | Block | What It Does |
|---|---|---|
| 1 | Greeting | "Welcome Back, {name}." plus a note when a claim is pending. |
| 2 | **This Week Near You** | One large card plus two medium cards: events in your city this week, live posts and deals, and One Business to Know. The business changes every week. With no city, a one-tap City card appears. Footer: "Get This Every Thursday". |
| 3 | **Since You Last Came** + Pick Up Where You Left Off | Up to 5 updates from places you saved and new businesses in your city. Hidden when nothing is new. No "more" link, so it isn't a feed. |
| 4 | Recently Saved | Large cards. |
| 5 | Activity, Contributions, Stats | Lifetime numbers move down here. Adds the row "Own a Business? Claim Your Page". |
| 6 | The Collective (Soon) | Low on the page while it's closed. |
| 7 | Footer | Settings, Sign Out. |

---

## How It Works

- **One weekly builder for the page and the Thursday email** (`lib/account/yourWeek.ts`), so both tell the same story.
- **Fallback ladder:**
  1. City events
  2. City posts and live deals
  3. Businesses new in the city in the last 14 days
  4. Last week's Featured nationwide

  Interests and saves change the order but never hide anything.
- **Home city:** onboarding's place maps to the nearest active city (within 60 miles), so most members get a city without being asked again.
- **Since You Last Came:**
  - Uses a private visit marker (`account_visits`). It's never shown to businesses, never used in analytics, and deleted with the account.
  - Window rules:
    - Reloads within 30 minutes show the same items.
    - A first visit looks back 7 days.
    - It never looks back more than 30 days.

---

## Tickets (Numbered from 378 When Work Starts)

| # | Ticket | Size | Flag |
|---|---|---|---|
| H1 | Port 361, 366 and 369: Notifications page, Business Replied email, new-post alert, WMAU, unsubscribe, notify cron, email previews | M | `habits` |
| H2 | Port 362 and part of 363: Recommended uses interests and city; Pick Up Where You Left Off | S | `accountHome` |
| H3 | Home city: nearest-city mapping, City card | S | `accountHome` |
| H4 | This Week Near You | L | `accountHome` |
| H5 | Since You Last Came | M | `accountHome` |
| H6 | Overview reorder, one claim prompt, faster loads | M | `accountHome` |
| H7 | Weekly Edit on the shared builder; Collective sections dropped while it's closed | M | `habits` |
| H8 | Merge `main` back into `staging/shop` (after H1 and after H7) | S–M | n/a |

**Stays on `staging/shop`:** list alerts, back in stock, reorder, Shop My List, orders, saved items.

---

## Founder Asks

- **Turn on the new My Account page on prod?** Flag: `FEATURE_ACCOUNT_HOME`. It sends no email; review it on the preview first.
- **Turn on habit emails on prod?** Flag: `FEATURE_HABITS`. Needs:
  - copy approval in `/admin/email-preview`
  - `EMAIL_PREFS_SECRET` and `SENDER_POSTAL_ADDRESS` in Vercel

Both flags stay off until the founder says yes.
