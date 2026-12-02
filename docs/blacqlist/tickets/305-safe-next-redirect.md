# Ticket 305: Safe `next` After Sign-In

**Status:** Merged #455 (`5336029`) 2026-12-02, founder "merge #454 and #455". Prod deploy success; `/api/health` 200 and `/api/health/flows` 5/5. Code only, no migration.

## Why

Signing in from `/sign-in?next=/%5Cexample.invalid` sent the browser to `http://example.invalid/`, another site. Measured on staging 2026-12-02 during the pre-D0 comprehensive check.

Every place that followed `next` checked the same thing: starts with `/`, doesn't start with `//`. Browsers read a backslash as a slash, so `/\host` is treated like `//host`, a link to another site. `searchParams.get` decodes `%5C` to `\`, so the encoded form gets through too. Onboarding was weaker still: it accepted any `next` starting with `/`, `//host` included.

Anyone could send a real-looking BLACQList sign-in link that dropped people on a look-alike page after they signed in.

## What Changed

| Where | Change |
| --- | --- |
| `lib/services/auth/safeNext.ts` (new) | `safeNext(raw, fallback)` and `safeNextOrNull(raw)`. Percent-decodes `raw` layer by layer and checks each layer: must start with one `/`; no `//`, no backslash anywhere, no control characters (tabs and newlines included), so no scheme. Then parses it against a dummy origin and requires the origin to stay put. Returns `pathname + search + hash`, or the fallback. No imports, so client components can use it. |
| `lib/services/auth/onboarding.ts` | `postSignInDestination` (the sign-in action's redirect) uses `safeNextOrNull`. Its local `isSafeRedirect` is gone. |
| `app/auth/callback/route.ts` | The PKCE callback uses `safeNext(next, '/onboarding')`. Its local `isSafeRedirect` is gone. |
| `lib/actions/auth/confirmOtp.ts` | The email-link confirm (`/auth/confirm` Continue) uses `safeNext(nextRaw, defaultNextFor(type))`. Its local `isSafeRedirect` is gone. |
| `app/onboarding/_components/OnboardingFlow.tsx` | After onboarding, `next` goes through `safeNextOrNull`; it used to accept `//host`. |

Valid paths behave as before: `/dashboard/upgrade`, `/claim/abc?x=1`, `/atlanta/…#reviews` and the like are kept as they are.

**Tests:** `tests/safe-next.test.ts` has 45 tests:

- sent to the fallback: `/\x`, `/%5Cx`, `//x`, `/\t/x` (a real tab and a literal backslash-t), newline, `/%09/x`, `%2F%2Fx`, `/%2Fx`, double-encoded `%252F` and `%255C`, a backslash later in the path, `https://x`, `http://x`, `javascript:`, `data:`, a path without a leading `/`, a leading space, empty, null, undefined;
- kept: valid paths with query and hash, `/search?q=50%25off`, `/reset-password`;
- sign-in destination: the staging repro (`/\host` and `/%5Chost`) now lands on `/account` or `/dashboard`;
- wiring: all four places import `safeNext` and the old checks are gone.

The sign-in repro and wiring tests fail on the old code. With the other auth and onboarding tests (`auth-confirm-flow`, `coming-soon-gate`, `onboarding-role`, `app-url`): 96 passing locally. Full unit suite on CI (PR #455): 6,547 passing, 303 skipped.

## Left As Is

- **Where `next` is written, not followed:** the sign-in and sign-up pages put `next` into a hidden field and into the link between the two pages. Nothing redirects there; the actions above check it. The proxy sets `next` from the request's own pathname.
- **Sign-up:** `signUpAction` doesn't read `next`; its email link always points at `/auth/callback` with no `next`.
- **The `_from` value in onboarding's save hand-off** carries the raw `next`, but nothing reads `_from`.
- **Happening Now clicks** (`/api/happening-now/[postId]`) can send people to an owner's `https://` button link. That is a link the owner saved on their post, not something in the URL, so it's by design.
- **Other in-site link checks** (`lib/assistant/store.ts`, `lib/assistant/page.ts`, `lib/tour/targets.ts`, `lib/editorial/inline.ts`) guard links that Cue, the tour or editorial content render, not a `next` from the URL. `lib/assistant/store.ts` still lacks the backslash check; it could move to `safeNext` in a later ticket.
