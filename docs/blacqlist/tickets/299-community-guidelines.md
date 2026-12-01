# Ticket 299: Community Guidelines Page and Terms Lines

**Status:** Merged #443 (`4f9e99c`) 2026-12-01, founder "merge #443"; Flyers & Ads and Report This Photo lines added by ticket 300. Copy only: no migration, no flag. Effective on posting, like the other pre-launch updates. The founder approves the exact wording before merge (GATE-PUBLISH). `[Needs professional review]`

## Why

On 2026-12-01 the founder set two rules for The BLACQList:

1. **AI images.** Owners may use AI images for flyers and ads, but not for photos that show what a customer is buying. Owners who need real photos or design help are pointed to the photographers and graphic designers on the site.
2. **Moderation.** Racist or discriminatory language or behavior gets an account banned. Behavior against the goal of uplifting Black-owned businesses gets it restricted.

The founder's picks (2026-12-01):

- **Restricted:** the account can't post anything new. Its pages stay up but leave Discover and search until the restriction is lifted.
- **Banned:** the account can't sign in. Its content is hidden, its pages can't be re-added, and any paid plan ends with no refund.
- **Who decides:** a person always decides. Reports and checks only flag. The user is emailed the reason and gets one appeal, by replying within 14 days.

Before this ticket, Terms §6 pointed to "our community standards", but no such page existed. This ticket is the written rule. Ticket 300 builds the photo checks and ticket 303 builds Restrict and Ban; both link here.

## What Changed

| Where | Change |
| --- | --- |
| `app/(public)/guidelines/page.tsx` | New Community Guidelines page with four sections. **Respect Everyone**: racist or discriminatory language or behavior means a ban. **Lift Each Other Up**: working against the goal means a restriction, with examples. **Real Photos**: AI is fine for flyers and ads but not for product photos, team photos show real people, and links go to photographers and graphic designers on Discover. **How We Enforce These Guidelines**: how to report, that a person decides, the email with the reason, and one appeal within 14 days. |
| `app/(public)/terms/TermsOfService.tsx` | §6 adds "racist" to the content bullet, and "community standards" becomes a link to the Community Guidelines, "which are part of these Terms". §8 adds three prohibited uses: hateful, racist or discriminatory content; AI-made images presented as real product photos (flyers and ads allowed); and working against the goal of supporting Black-owned businesses. §12 adds a "Restricting and banning accounts" paragraph. |
| `lib/legal/policyUpdate.ts` | New `COMMUNITY_GUIDELINES` (date and link). A note on `TERMS_PAID_PLANS.postedOnLabel` (still December 1, 2026). |
| `components/nav/public-footer.tsx` | "Community Guidelines" link in the legal row. |
| `proxy.ts` | `/guidelines` added to the coming-soon allowlist next to `/terms`, because the Terms and the ticket 303 emails link to it. |
| `app/sitemap.ts`, `lib/assistant/page.ts` | `/guidelines` added to the sitemap and to the top routes, so it's never read as a city. |

**What stays as it is:**

- §12's "for any other reason at our discretion" stays. The new paragraph adds to it and doesn't replace it.
- No 14-day email (§15). This follows the founder's pre-launch practice of making updates effective on posting.
- The page doesn't yet mention the Flyers & Ads album or Report This Photo. Ticket 300 adds those lines when it ships them.

**Legal:** `[Needs professional review]`. Every rule targets conduct and applies to every account the same way, never to who someone is. The page says so outright. Counsel should check this against 42 U.S.C. 1981 and the Unruh Act (`docs/blacqlist/legal/legal-pages-and-discrimination-risk-review.md`). It is added to the counsel list in next-actions.

**Tests:**

- `tests/community-guidelines.test.ts` pins:
  - each rule: ban, restrict and what that means, conduct not identity, real photos, the creatives links, a person decides, one appeal within 14 days;
  - no "verified" and no em dashes;
  - the two Terms links and the new §8 and §12 lines.
- `tests/coming-soon-gate.test.ts` lets `/guidelines` through.

## Left As Is

- **Report links** on reviews, replies and photos come in tickets 300 and 303. Today only messages have one, and the page also gives the support email.
- **Shop seller rules** (`docs/blacqlist/legal/marketplace/`) keep their own product-photo policy for post-launch. They agree with this page.
