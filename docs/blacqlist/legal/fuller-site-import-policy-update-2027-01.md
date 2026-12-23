# Privacy Policy and Terms Update: Fuller Website Import (Draft for Review)

> **Disclaimer:** This output is informational and does not constitute legal advice. Requirements vary by jurisdiction, business type, and product specifics. Consult a licensed attorney for guidance applicable to your situation before relying on any of the following.

_Drafted: 2026-12-23 · Ticket 475 · Status: **waiting for the founder's review.** Every changed sentence is [Needs professional review]._

## Why

The live Privacy Policy says "We read the public page you give us once, when you ask. Nothing is copied that you don't pick." The fuller import (`FEATURE_IMPORT_FULL_FILL`, `FEATURE_FILL_FROM_SITE`) reads more than one page, sends the words to Anthropic, and keeps some finds the owner hasn't put on their page. The Terms say "that one request". Turning it on under today's text would break both.

## Decisions

| Decision | Choice |
|---|---|
| Order | New editor first (on in production 2026-12-23), fuller import after notice (founder, 2026-12-23) |
| Notice | Email every confirmed account, then wait 14 full days (founder, 2026-12-23) |
| Dates | Proposed: takes effect **Tue Jan 12, 2027**, which needs the email out by the end of **Mon Dec 28, 2026**. If it slips, both labels and `effectiveAt` in `lib/legal/policyUpdate.ts` move, and are deployed, before the send. The script refuses to send late |
| Where the new text shows | `/privacy/upcoming` and `/terms/upcoming` until the date, then `/privacy` and `/terms` by themselves |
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

## For the attorney

1. Is reading the owner's site when they open the editor, without a tap, covered by the Terms wording ("you're directing us to")? **Medium.** The other choice is a button.
2. Is 14 days by email enough for this change, and may continued use count as acceptance? **Medium.**
3. Does the browser's local storage copy need a line in the Cookie Policy? **Low.**

## Before the import is turned on

- [ ] The founder approved the text and the email (GATE-PUBLISH, GATE-COMMS)
- [ ] `/privacy/upcoming` and `/terms/upcoming` live, then the email sent at least 14 full days before the date
- [ ] `/privacy` and `/terms` show the new text
- [ ] `import_held` on production and checked (GATE-DATA)
- [ ] Both switches turned on together, with the founder's OK
