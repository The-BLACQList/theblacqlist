# 490: The policy email in the new email look

**Founder, 24 Dec 2026:** "Surface the policy email, both the wording and layout. I want to make sure the layout is in line with our new style. Check in with creative and design for clarity on this". Plan approved the same day.

The notice for the 12 Jan 2027 update (ticket 475) still used the old email frame. Creative and Design both said it did not match the new look, and that its footer was too pale to read (2.5 to 1).

## What changes

- **Layout:** square color bands, our logo, Jost headings, Inter text at 16px, amber buttons. Real h1, h2 and h3 headings.
- **Fonts:** loaded from our own site (`public/fonts/email/`), never from Google. Apps that block web fonts use the backups.
- **Wording:** the founder's own text (24 Dec 2026), word for word, except for the changes below.
- **Links at the top:** the two policy names in the opening link to the upcoming pages, because the buttons come last (Creative, 24 Dec).
- **Test send:** `scripts/ops/send-policy-notice.ts --test` sends one copy to one typed address. It never prints the address and marks nobody as sent.

## Changes to the founder's text

The founder approved these on 24 Dec 2026, as a plan. The final look and wording still need their OK. Each one keeps the email true to the policies in ticket 491 on the day it goes out.

1. **Content license:** the new Terms rewrite it, so "remain subject to our existing content license" is replaced.
2. **Bans and refunds:** no refund only for a material breach, and lost time is made up if a ban is reversed.
3. **Prices:** *standard* prices are the same for every business. Discounts are allowed.
4. **Names we filter out:** the Page owner's name, not every personal name.
5. **Covering a receipt:** the business name, date and total have to stay visible.
6. **"Two" corrections:** there are more than two, and some are missing details.
7. **"Effective immediately":** they are already live when the email goes out.

Three corrections were added on the founder's pick ("Add the corrections only"): Receipt Photos, Search and Voyage AI, and Additional Information We Collect. How We Record Your Activity also gained one sentence on Global Privacy Control.

Left to the policies themselves, also the founder's pick: totals needing five different people, who can join, state privacy rights, and claim documents deleted after 12 months.

Our logo replaces the typed "THE BLACQLIST™".

## Not in this ticket

- Moving any other email to this look.
- The send itself. Only the founder runs it.

## Release

Ticket 491 goes live first, because the email says its corrections are already in effect. The founder OKs the look and wording, then the merge on green checks. The founder opens `/privacy/upcoming` and `/terms/upcoming`, sends a test to themself, counts, then sends by the end of Mon 28 Dec 2026, so the 12 Jan start holds.

**Update, 30 Dec 2026:** the send missed 28 Dec. Ticket 501 moves the start to January 19, 2027, and the send to the end of Monday, January 4.
