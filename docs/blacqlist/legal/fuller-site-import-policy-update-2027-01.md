# Privacy Policy and Terms Update: Fuller Website Import and Wording Corrections (Draft for Review)

> **Disclaimer:** This output is informational and does not constitute legal advice. Requirements vary by jurisdiction, business type, and product specifics. Consult a licensed attorney for guidance applicable to your situation before relying on any of the following.

_Drafted: 2026-12-23 · Ticket 475 · Status: **475's wording is live; the second review's wording (ticket 491) is waiting for the founder.** Every changed sentence is [Needs professional review]._

_Updated 2026-12-23: the founder asked an outside reviewer to read this text, then approved making the factual corrections below. Nothing is published or sent until they approve the final wording._

## Why

The live Privacy Policy says "We read the public page you give us once, when you ask. Nothing is copied that you don't pick." The fuller import (`FEATURE_IMPORT_FULL_FILL`, `FEATURE_FILL_FROM_SITE`) reads more than one page, sends the words to Anthropic, and keeps some finds the owner hasn't put on their page. The Terms say "that one request". Turning it on under today's text would break both.

## Decisions

| Decision | Choice |
|---|---|
| Order | New editor first (on in production 2026-12-23), fuller import after notice (founder, 2026-12-23) |
| Notice | Email every confirmed account, then wait 14 full days (founder, 2026-12-23) |
| Dates | Takes effect **Tue Jan 19, 2027**, which needs the email out by the end of **Mon Jan 4, 2027** (founder, 2026-12-30, ticket 501). It was Jan 12, but the email missed Dec 28. If it slips, both labels and `effectiveAt` in `lib/legal/policyUpdate.ts` move, and are deployed, before the send. The script refuses to send late |
| Where the new text shows | `/privacy/upcoming` and `/terms/upcoming` until the date, then `/privacy` and `/terms` by themselves |
| Two false statements | Corrected the day this is posted, not on the date: "stored in anonymized form" and "cannot be traced back to any individual" in the Privacy Policy. Its "Last updated" date moves with them. The notice email says so |
| Every other wording change | Waits for the same date as the import, and is in the same email |
| Cookie Policy | Not changed. The found services are remembered in the browser's local storage, not a cookie. Requires confirmation |

## Each sentence, checked against the code

| What the text says | Where the code does it |
|---|---|
| Up to four more public pages on the same site | `lib/import/morePages.ts`, `MAX_MORE_PAGES = 4`, same site only |
| A Shopify store's public product list; names and types only | `lib/import/products.ts` |
| robots.txt followed, no login, no cookies, for every page | `lib/import/siteImportCore.ts` |
| Also read when the editor or page setup opens, if the page has a website and no services | `components/listings/finish/FoundServices.tsx`, on mount |
| Your browser remembers what we found for a week | Same file, local storage. "Usually", because a failed read isn't remembered, and another browser starts fresh |
| Words go to Anthropic; emails, phone numbers, street addresses and the owner's name come out first | `lib/ai/siteFill.ts`, `lib/ai/sanitize.ts` |
| AI can suggest services and prices, questions and answers, hours, year founded, price range | `lib/ai/siteFill.ts` |
| Nothing goes on the page until the owner picks it | `components/listings/finish/SiteImport.tsx` review step; Services adds on tap |
| Kept for later: extra photos (link and description), social links, questions, the full About | `lib/import/held.ts`; only when the owner saves an import |
| Not shown to the public | `20270113000000_import_held.sql`: owner-only rules, signed-out access removed |
| Deleted when added, when the owner chooses "Don't Keep These", or when the account is deleted | `lib/actions/dashboard/importHeld.ts`; `lib/actions/account/deleteAccount.ts` (added in this ticket: a page outlives its owner's account, so the finds had to be removed on their own) |

## The corrections, checked against the code

**Live the day it's posted (Privacy Policy)**

| What the text says now | Where the code does it |
|---|---|
| Views, saves and taps are linked to a signed-in account; the link is removed on deletion | `app/api/analytics/event/route.ts` stores `user_id`; the foreign key sets it to null. Confirmed on production 2026-12-23: 183 rows carry an account |
| Few-or-no-result searches: words, city, category; no account, IP or location; no emails or phone numbers; 90 days | `lib/search/zeroResultLog.ts`; `20261022000000_search_events_retention.sql` |
| Page visits: page and tab number; no account or IP; 90 days; off with Global Privacy Control. The same number goes with taps | `app/api/analytics/event/route.ts`, `lib/analytics/client.ts`; `20261221000000_page_visit_retention.sql`; same wording as the Cookie Policy |
| Owners see totals, not who | The dashboard. See "Product gaps" 3 |
| Totals wait for 5; The Collective names businesses at 1 receipt and up to five of the newest; one receipt's amount can sometimes be worked out | `lib/spend/aggregate-privacy.ts`; `TICKER_ROWS` in `lib/spend/collective-demo.ts`; `/flow-map/methodology`, section 5 |

**From the date**

| What the text says | Where the code does it |
|---|---|
| Terms 6: public content keeps the license; receipts and claim documents are private and not published; reviews aren't reworded | Receipts and claim documents are in private storage; `lib/actions/admin/moderateReview.ts` only publishes, rejects or removes |
| Terms 7, Privacy 5: the business sees the photo, amount, date, first name and last initial while a receipt waits; the email has no amount or photo | `lib/spend/owner-receipts.ts`; `lib/email/templates/receipt-to-verify.tsx` |
| Terms 2: what Verified and Certified mean; neither is for sale | `/about/trust`; `lib/services/trust/certification.ts` |
| Terms 4: same price for everyone; ownership doesn't change search order | `/how-ranking-works`, `/about/trust` |
| Terms 12: a ban ends any paid plan, no refund | `accountStanding.ts`; Terms 13.9 |
| Terms 12: surviving sections are 6, 9, 10, 11, 13 (for anything owed) and 14 | The old list was numbered before Creator Pages became section 5 |
| Privacy 3 and 6: which emails we send; Stripe is in use; The Collective, not the Circulation Map | `lib/email/templates/` |
| Privacy 7: counted totals stay after deletion, with nothing linking to the person | `lib/actions/account/deleteAccount.ts` |
| Anthropic may not train on what we send; normally deletes within 30 days; can keep some longer | [Commercial terms](https://www.anthropic.com/legal/commercial-terms), [retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), [training](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training), read 2026-12-23. Assumes standard commercial terms and no separate agreement. The data processing addendum was not read. Requires confirmation |

## The second review (ticket 491), checked against the code

The founder brought a second outside review on 2026-12-24 and chose to fix the text first and send one email. Their choices: 5 different people for a total; paid time made up after a reversed ban; creators of any race; state privacy rights; ownership documents deleted after 12 months; content may be featured, but paid ads need separate permission. **Indemnification is left out until a lawyer approves it.**

**Live the day it's posted (Privacy Policy)**

| What the text says | Where the code does it |
|---|---|
| Ownership: Black-owned unless listed as an Ally; only the Ally label shows; no guessing | `listings.ownership_label` defaults to `black_owned`; Cue's prompt forbids describing anyone's race; nothing in `lib/ai` or `lib/import` infers it |
| Ownership tags are public | `attachIdentityChips` in `lib/listings/query.ts` |
| Claims, bookings, messages, plans, mailing list, reports | `claims`, `booking_requests`, `messages`, `subscriptions`, `launch_subscribers`, `problem_reports`, checked on production 2026-12-24 (structure and counts only) |
| Activity and analytics are separate records that share a tab number on taps; Global Privacy Control stops only page visits | `lib/analytics/client.ts`; `app/api/analytics/event/route.ts` |
| Marketing emails have an unsubscribe link | **A promise for the first send.** No code sends to the list yet |
| What the business sees; the photo can show anything printed | `lib/spend/owner-receipts.ts`; `lib/email/templates/receipt-to-verify.tsx` |
| Receipt photos deleted 12 months after review | `lib/services/expiry/receiptPhotos.ts` (ticket 483) |
| Voyage doesn't keep or train on the text | The founder saw "Opted Out" in the Voyage dashboard 2026-12-24. [Voyage's FAQ](https://docs.voyageai.com/docs/faq) says that means zero-day retention. **Recheck if the account or plan changes** |
| A reported message shows a few before and after | `/admin/reports/messages`, up to 3 before and 2 after |
| Backups | No period is given. **Requires confirmation** |

**From the date**

| What the text says | What makes it true |
|---|---|
| 5 or more different people; the newest list waits for the same | **Ticket 493, needed before the date** |
| Ownership documents deleted 12 months after a decision, and with the account; contact details removed from claims and bookings | **Ticket 492, needed before the date** |
| Rights, reply times, appeals | By hand: `admin-guides/privacy-requests-and-appeals.md` |
| Repeat copyright infringers | By hand: `admin-guides/repeat-copyright-complaints.md` |
| Paid time made up after a reversed ban | By hand: `admin-guides/paid-time-after-a-reversed-ban.md`. Lifting a ban doesn't bring back the plan |
| Yearly reminder names the date, price, how often, and how to cancel | Stripe sends it, 30 days before. **Read the real email before the first yearly renewal.** No live plans on 2026-12-24 |
| Standard prices are the same for everyone | `lib/stripe/plans.ts`; one price per plan. Also on How Ranking Works, About and in Cue's answer |

**Not used from the review:** the line "These are our updated Terms of Service" (each version already shows its date), the full counter-notice steps, and the copyright agent's phone number, which waits until the founder confirms the registration shows it.

## Product gaps found, not fixed here

1. ~~Nothing deletes an old receipt photo while the account stays open.~~ Fixed 2026-12-23: 12 months (ticket 483).
2. A receipt photo under 1.5 MB is stored as uploaded, so it can keep hidden location data. The text doesn't claim otherwise. The copy sent to Anthropic is cleaned.
3. A database rule lets a page's owner read the raw usage rows for their own page, including the account id. Nothing on the site shows it. Fixed 2026-12-23 (ticket 482).

## For the attorney

1. Is reading the owner's site when they open the editor, without a tap, covered by the Terms wording ("you're directing us to")? **Medium.** The other choice is a button.
2. Is 14 days by email enough for this change, and may continued use count as acceptance? **Medium.**
3. Does the browser's local storage copy need a line in the Cookie Policy? **Low.**
4. Is it right to post the two corrections straight away and email about them after, rather than wait 14 days? They describe what already happens. **High.**
5. The public content license and the new Private Submissions wording, and the limit on what owners may do with a receipt. **Medium.**
6. Left for a later update, not changed here: indemnification, court venue, the full copyright process, and Terms 15 ("must stop using").
7. New in ticket 491, please read first: the race-related wording (Terms 4 and 5), the state rights list and reply times (Privacy 8), the content license (Terms 6), and refunds after a ban (Terms 13.9). **Medium.**

## Before the import is turned on

- [ ] The founder approved the text and the email (GATE-PUBLISH, GATE-COMMS)
- [ ] `/privacy/upcoming` and `/terms/upcoming` live, then the email sent at least 14 full days before the date
- [ ] Tickets 492 and 493 live before the date, because the text promises both
- [ ] `/privacy` and `/terms` show the new text
- [ ] `import_held` on production and checked (GATE-DATA)
- [ ] Both switches turned on together, with the founder's OK
