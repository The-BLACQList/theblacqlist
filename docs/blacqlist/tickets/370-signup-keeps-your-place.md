# Ticket 370: Sign-Up Keeps Your Place

**Status:** DONE. Merged #568 `0b71958e` 2026-12-15 (founder OK), prod deploy Ready, no errors in runtime logs. Code only, no migration, no Supabase dashboard change.

## Why

This is F1 in the friction review of 2026-12-15 (`docs/blacqlist/product/friction-review.md`). The 4 accounts made in the last 30 days never came back after their first hour.

Someone who taps Save, Review, Message, a plan or Claim while signed out goes through sign-up, the confirm email and onboarding. They then land on `/account/saved` or `/claim`, and the page they started from is gone.

## What Changes

- **Sign-up keeps the place.**
  - `signUpAction` cleans the form's `next` (`safeNextOrNull`) and stores it as `signup_next` in the new account's user_metadata.
  - The confirm-email template still lands on `/onboarding`. The onboarding page reads `signup_next` (`lib/services/auth/signupResume.ts`) and the flow sends people there when it finishes.
  - This works when the email is opened on another device, and needs **no change to the Supabase confirm template** (the earlier "template step" for the founder is no longer needed).
  - On the Owner step, Search for My Listing and Add My Business keep the saved page when it sits under `/claim` or `/add-business` (for example `/claim?plan=growth`).
  - `signup_next` is cleared when onboarding completes.
  - The unused `?_save=` branch in the onboarding flow is removed (nothing ever read it).
- **A Save finishes after sign-in.**
  - Signed out, Save goes to sign-in with `next` = this page + `?pending_save=<id>`. The browser also keeps a marker (`bl_pending_save`, 24 hours).
  - Back on the page, the matching Save button saves once, only when the URL and the marker agree. The param is then removed from the address.
  - A link someone else sends can't save anything. A resumed save that is still signed out stops quietly, so it never loops.
  - Save buttons for the same listing now stay in step with each other.
  - Sign-in's copy for this case: "Sign in and we'll save this place and take you right back to it."
  - Code: `lib/saves/pendingSave.ts`, `SaveButton`, `SaveIconButton`.
- **Review and Message come back open.**
  - The review sign-in link returns to `#write-review`.
  - Signed-out visitors now see "Sign In to Write a Review" on listings that already have reviews (before, they saw nothing).
  - The message sign-in link returns to `#send-message`.
- **The proxy keeps the query.** A signed-out visit to a protected page sends `next` = path + query (for example `/claim?plan=growth&cycle=year`). Before, only the path was kept, and the query was left loose on `/sign-in`.
- **Owner preselected.** Sign-up starts on "I run a business…" when `next` is under `/claim`, `/add-business`, `/dashboard` or `/for-business`.
- **Resend Confirmation Email.**
  - The button is on the sign-up "Check Your Inbox" screen and on `/verify-email`. Sign-in's "Please verify your email first" error links to it.
  - It uses `supabase.auth.resend` with Turnstile, which Supabase enforces.
  - The reply never says whether an account exists. Only "please wait a minute" (rate limit) and the robot check are told apart.
- **Welcome email after onboarding.**
  - The welcome email is no longer sent at sign-up, where it competed with the confirm link. It goes out once, the first time onboarding completes, using `after()` in `setOnboardingRoleAction`.
  - Owners get the "Add or Claim Your Business" button (to `/claim`); supporters keep "Explore Businesses".
  - Only accounts flagged `welcome_pending` at sign-up get it, so older accounts never get a second welcome.

## Checks

- **New:** `tests/signup-keeps-your-place.test.ts` (19 tests) covers:
  - `signup_next` stored, and never an off-site value;
  - no email at sign-up;
  - the Owner preselect paths;
  - the welcome email sent once, role-aware, with its flags cleared;
  - the pending-save URL and marker rules: once only, no marker means no save, wrong id, too old;
  - the proxy keeping the query;
  - the resend error mapping.
- **Updated:** `no-unawaited-send-email` (the welcome email moved), `onboarding-role`, `simplicity-explain`, `sign-up-errors`, `messaging-rules`.
- **Results:** the full vitest suite passes, and `tsc --incremental false` and `eslint` (changed files) are clean.
- **Preview walk (before merge):**
  - signed out, Save on a listing → sign up → confirm → onboarding → back on the listing, saved;
  - `/claim?plan=growth` signed out → sign-in `next` keeps the plan;
  - Resend on `/verify-email`.

## Not Changed (Follow-Ups)

- **Owner no-page upgrade:** a user with no page who lands on `/dashboard/upgrade` still goes to `/account` (F4, Owner Path).
- **Paid plan after sign-up:** a plan picked on `/pricing` before sign-up survives only as far as its `next` link carries it (F4).
- **Magic-link sign-in:** waits for the founder's answer to D1.
