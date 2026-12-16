# Ticket 371: Quick-Fix Batch

**Status:** Merged #572 `cc8214fe`. Code only, no migration.

## Why

This is F3 in the friction review of 2026-12-15 (`docs/blacqlist/product/friction-review.md`, §3). Each item is a small spot where a shopper or owner hits a wrong word, a dead end or a needless error.

Every item was checked against the code before building. Some fell away or need a decision (see "Left Out").

## What Changes

- **Websites without `https://` are accepted.** "glowsalon.com" becomes "https://glowsalon.com" in the page editor, Add a Business and Send for Review (`lib/listings/websiteUrl.ts`). Anything with a scheme is left as typed, so each form's own check still decides (the editor still refuses `http://`).
- **After Send for Review**, the main button is **Keep Building Your Page** (→ `/dashboard`), with Explore the Directory second. It was Explore the Directory and My Account.
- **Free owners with new reviews** see **Read New Reviews**, "…no reply yet. Replying comes with Starter." They were told to Reply to Reviews, then hit the plan error after typing.
- **The editor's status chip** reads Live, In Review or Draft (`statusLabel`), not the raw "published"/"pending"/"draft".
- **Saved page empty states** name the real buttons: "Tap Save on any business page…" (it said "heart icon"; the icon is a bookmark) and "Go to All Saved and tap the list button beside a business…" (the list button is on the Saved page, not the business page).
- **Cue's limit line** no longer blames "this minute". The same line covers the per-minute, daily and monthly limits: "I can't take more questions right now. A plain search still works."
- **Claim rejected email:** the "submit a new claim" link goes to `/claim` (it went to `/for-business`).

Already done in ticket 370: Write a Review shows for signed-out visitors once a listing has reviews.

## Left Out

- **Mobile quick bar Call and Directions:** at 375px two more 44px buttons squeeze the main button to about 63px. Needs a design pick (for example, inside the More menu).
- **Events sorted by date:** needs a change to the search SQL function, so it's bigger than S. Fits F6 or its own ticket.
- **Google Calendar link for events:** a feature, not friction; `.ics` works today.
- **Tap targets under 44px:** needs a measured pass in a browser; not done here.
- **Hours default (9–5 every day) and "Copy Monday to Weekdays":** a new control; F4.
- **Address with no map pin:** telling the owner needs a new notice after save; F4.
- **Payment-failed email:** already links to `/dashboard/upgrade`, where paying owners manage billing. No change.
- **Claim form email prefill:** dropped. It would put the person's own (often personal) address in the business-verification field and weaken the check.

## Checks

- `tests/quick-fixes-371.test.ts` (new), `tests/business-home.test.ts` (Free owner item), `tests/assistant-store.test.ts` (new limit line).
- Typecheck, lint on changed files, full unit suite.
