# 491: Privacy Policy and Terms, the Second Legal Review

**Founder, 24 Dec 2026:** fix the text first, then send one email by the end of Mon 28 Dec. Publishing waits for the founder's "wording approved" on the exact words.

## What changes

- **When posted (Privacy Policy only):** corrections to what already happens. Search text, receipts, activity records, what Anthropic keeps, and features the page didn't name.
- **On Jan 19, 2027 (both; was Jan 12, moved by ticket 501):** new terms, held behind the same `importUpdate` switch as ticket 475. The live Terms don't change before then.
- **To match:** How Ranking Works, About, and Cue's pricing answer now say "standard prices".
- **By hand:** three guides in `docs/blacqlist/legal/admin-guides/`.

Every sentence is matched to the code in `docs/blacqlist/legal/fuller-site-import-policy-update-2027-01.md`. The email's new lines are in `docs/blacqlist/legal/policy-email-lines-491.md`, for PR #743.

## Before the merge

1. The founder writes "wording approved".
2. Set both `postedOnLabel` dates in `lib/legal/policyUpdate.ts` to the merge day.

## Needed before the start date (Jan 19)

Tickets 492 and 493. The new text promises both. If either slips, the date moves.

## Left out

Indemnification (waits for a lawyer), the full copyright counter-notice steps, a backup time limit, and the copyright agent's phone number until the registration is checked.
