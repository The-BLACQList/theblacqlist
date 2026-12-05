# Ticket 318: Legal Wording, Spend Data and a Typo

**Status:** PR #466 open. Founder (via Ops, 2026-12-05 ~7:50 AM): merge once CI is green, and change the community spend line in the same PR. Has to merge by Sun 6 Dec (before the Mon 7 freeze). If it misses that, it waits until after the D0 watch.

## Why

On 2026-12-05 the founder reviewed the live Privacy Policy and Terms (main `c70cc46`) in the Ops session. This was a founder review, not a counsel review, and the counsel commitment is released. AI help, the creator tick boxes and section 13 are OK as they are. Two fixes came out of it (Ops record: `operations-department/ventures/theblacqlist/22_rooms/public-flip/notes/legal-review-2026-12-05.md`):

1. **Spend data is "aggregated", not "anonymized".** The founder said: "Just 'aggregated'."
2. **Typo in Terms section 5, Partnerships:** "The The BLACQList does not make introductions". The extra word came in with `12fc22f` (ticket 262, 21 Nov), where the text wraps across a line break.

## What Changed

| Where | Before | After |
| --- | --- | --- |
| Privacy, How We Use | Generate anonymized community spend data … | Generate aggregated community spend data … |
| Privacy, receipts section | Generate anonymized, aggregated community spend totals … | Generate aggregated community spend totals … |
| Terms, receipts | You consent to your anonymized spend data being included … | You consent to your spend data being included … |
| Terms §5 Partnerships | … own statement. The The BLACQList does not … | … own statement. The BLACQList does not … |
| /account/community-spend (signed in) | All totals are anonymized. | All totals are aggregated. (founder 2026-12-05, so members see one word everywhere) |
| `lib/legal/policyUpdate.ts` | Privacy and Terms "Last updated: December 1, 2026" | "Last updated: December 5, 2026". Terms §15 says this date shows the most recent revision. Change it if the merge happens on a later day. |

- **Left unchanged, as asked:** Privacy lines about usage and analytics data and retained listings (122, 161, 710, 711). These describe analytics, not spend.
- **No notice email.** The founder said: "drop this. It will go into effect after launch."

## Checks

- `tests/legal-wording-318.test.ts` is new: the spend lines say aggregated, analytics keeps "Anonymized", and there is no doubled "The".
- `tests/terms-paid-plans.test.ts` now expects the new date.
- `npx tsc --noEmit`, eslint on the changed files, `npx vitest run`.

## Left As Is

- Code comments that say "anonymized" (flow-map and community-spend routes, deleteAccount) aren't user-facing.
