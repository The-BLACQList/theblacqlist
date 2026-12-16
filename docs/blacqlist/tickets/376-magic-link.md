# Ticket 376: Sign In with an Email Link

**Status:** Merged #590 `ba2b0255` (founder OK 2026-12-16). Code only, no migration. Magic Link template set on staging and prod 2026-12-16 (below).

## Why

This is D1 from the friction review of 2026-12-15 (`docs/blacqlist/product/friction-review.md`). The founder said yes on 2026-12-16: add an emailed sign-in link alongside the password.

Almost no one returns after signing up. A forgotten password is one more reason not to come back. A link in the inbox gets them in with no password at all.

## What Changes

**1. "Email Me a Sign-In Link" on Sign In**
- A new link under the password form goes to `/sign-in/link`. It keeps `next`, so a visitor sent to sign in from a Save, a review or the dashboard comes back to the same place.
- `/sign-in/link` asks for an email, shows the Turnstile check (D4: Turnstile stays) and then says "Check Your Inbox".
- The password form is unchanged.

**2. Existing Accounts Only**
- The link is sent with `shouldCreateUser: false`. A new person still goes through `/sign-up`, which keeps the role pick and the Terms checkbox.
- An email with no account gets the same "Check Your Inbox" as one with an account, so the form can't be used to find out who has an account (same rule as forgot-password, ticket 328). A banned account is treated the same way.
- Captcha, rate-limit and bad-address errors show a message. Anything else shows "could not send" and goes to Sentry, without the email.

**3. Where the Link Lands**
- The same place a password sign-in would (`postSignInDestination`): `next` if it is safe, else onboarding if it isn't finished, else Business Home for page owners, else Account.
- A failed, expired or used link goes to `/sign-in?error=sign_in_link_expired`, which says so and offers "Send a New Link".
- Signed-in visitors who open `/sign-in/link` go to Account, like the other auth pages.

## How the Link Works

The link always points at `/auth/callback?flow=sign_in` (plus `&next=…`). That one URL works with both email templates:

- **Today's template (default `{{ .ConfirmationURL }}`):** Supabase verifies, then sends a PKCE `?code` to the callback, which signs the person in. This works only in the browser that asked for the link, like the old sign-up confirm.
- **After the template step below:** the link carries `token_hash` and `type=magiclink`. The callback forwards it to the `/auth/confirm` interstitial, which verifies only when the person taps Continue. This works on any device, and mail scanners can't use up the link.

## Magic Link Template (Done 2026-12-16)

Set on staging, then on prod with the founder's OK, through the Management API. Subject "Your Sign-In Link for The BLACQList". Authentication → Emails → **Magic Link** now links to:

```
{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=magiclink
```

- `{{ .RedirectTo }}` is the callback URL above. It always has a `?`, so the `&` is correct.
- Before this, the link worked only in the browser that asked for it.

## Files

- New:
  - `lib/auth/sign-in-link.ts`: link URL and error mapping.
  - `lib/actions/auth/sendSignInLink.ts`: the action.
  - `app/(auth)/sign-in/link/page.tsx`: the page.
- Changed:
  - `app/(auth)/sign-in/page.tsx`: the new link and the expired-link message.
  - `lib/services/auth/confirmLink.ts`: `magiclink` type and its failure redirect.
  - `lib/actions/auth/confirmOtp.ts`: `magiclink` lands via `postSignInDestination`.
  - `app/auth/confirm/page.tsx`: "Sign In to The BLACQList" copy.
  - `app/auth/callback/route.ts`: `flow=sign_in` on the PKCE path.
  - `proxy.ts`: `/sign-in/link` in `AUTH_PAGES`.
- Tests: `tests/sign-in-link-376.test.ts` (new) and `tests/auth-confirm-flow.test.ts` (`magiclink` is now accepted).

## Check

- Typecheck, lint and the full unit suite pass (383 files, 7,397 tests).
- Local walk against staging with the new template (link from `generateLink`, no email sent): 3 of 3 passed.
  - With `next`: confirm page, Continue, lands on `next`.
  - Without `next`: an onboarded supporter lands on Account.
  - The same link again: "That sign-in link has expired or was already used." with Send a New Link.
- Not checked: a real inbox round trip on prod.
