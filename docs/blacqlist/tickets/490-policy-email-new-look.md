# 490: The policy email in the new email look

**Founder, 24 Dec 2026:** "Surface the policy email, both the wording and layout. I want to make sure the layout is in line with our new style. Check in with creative and design for clarity on this". Plan approved the same day.

The notice for the 12 Jan 2027 update (ticket 475) still used the old email frame. Creative and Design both said it did not match the new look, and that its footer was too pale to read (2.5 to 1).

## What changes

- **Layout:** square color bands, our logo, Jost headings, Inter text at 16px, amber buttons. Real h1, h2 and h3 headings.
- **Fonts:** loaded from our own site (`public/fonts/email/`), never from Google. Apps that block web fonts use the backups.
- **Wording:** five small changes, each meant to keep the meaning.
  1. "some of it explains what we already do more clearly" is now "some of it is a clearer explanation of what we already do".
  2. The AI item names Anthropic instead of "it" three times.
  3. "we remove that link" is now "we remove that connection".
  4. Item titles are in Title Case, on their own line.
  5. The Terms of Service get their own button instead of a sentence with a link.
- **Test send:** `scripts/ops/send-policy-notice.ts --test` sends one copy to one typed address. It never prints the address and marks nobody as sent.

## Not in this ticket

- Moving any other email to this look.
- The send itself. Only the founder runs it.

## Release

The founder OKs the look and wording, then the merge on green checks. The founder opens `/privacy/upcoming` and `/terms/upcoming`, sends a test to themself, counts, then sends by the end of Mon 28 Dec 2026, so the 12 Jan start holds.
