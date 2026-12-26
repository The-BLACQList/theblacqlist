# 500: Show "Check Your Inbox" After Sign-Up on Phones

**Status:** built, waiting for the founder's OK to merge (2026-12-26).

## Problem
On a phone, Create Account sits far down a long form. When sign-up works, a much
shorter card replaces the form and the browser stays scrolled down. The person
sees the footer. "Check Your Inbox" is above the screen, so they may never look
for the email.

Found 2026-12-26 in a staging sign-up walk at 390x844.

## Change
- `app/(auth)/sign-up/page.tsx`: when sign-up succeeds, move focus to the
  heading and scroll it to the middle of the screen.
- Focus also means a screen reader reads the message.
- No copy, form, email or account change.

## Checks
- `tests/sign-up-message-in-view-500.test.ts`
- A staging sign-up at phone, short phone, sideways phone and desktop sizes.
- Not checked: a real iPhone.

## Undo
Revert the PR. No data or settings change.
