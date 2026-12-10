# Ticket 356: A Dropped Connection Keeps the Owner on Their Step

**Status:** Merged #505 `5158bd62` 2026-12-10, prod deploy Ready. Code only, no migration.

## Why

Sentry, 10 Dec 21:42 UTC, production: `TypeError: Load failed` on `/add-business?as=business` (iPhone, the Google app, iOS 27.2.1, release `c27528db`). One event. `handled: yes`, mechanism `generic`. The founder: "yes fix it".

"Load failed" is how Safari and iPhone apps report a request that never completed, usually because the phone lost its signal or the visitor switched apps mid-step. It is not a bug in the page. What the page did next was the bug:

- Three Add Your Business steps await a server action inside `startTransition` with no `try`: reading the owner's site (`readSiteAction`), bringing in its photos (`importSitePhotosAction`) and the final Save My Draft (`createListingAction`).
- A server action is a network request. When it throws, React sends the error to the nearest error boundary.
- The app had none below the root, so `global-error.tsx` replaced the whole page with Next's blank "Application error" screen and reported it. That is the `handled: yes` / `generic` event.

The owner's answers were not lost. The Quick Start saves its draft on the phone and resumes on reload. But they were left on a blank screen with no way back.

## What Changes

| Where | Change |
|---|---|
| `lib/net/callAction.ts` | `callAction(() => someAction(...))` never throws. A dropped connection (`TypeError` with the browser's own words: "Load failed", "Failed to fetch", Firefox's "NetworkError…", "Network request failed", "The network connection was lost.") comes back as "We couldn't reach The BLACQList. Check your connection and try again." and is not sent to Sentry. Anything else comes back as "Something went wrong. Please try again." and is sent to Sentry. |
| `app/add-business/_components/quick-start/QuickStart.tsx` | Save My Draft goes through `callAction`. A drop shows the message in the existing red alert above the buttons; the owner stays on the last step and taps Save My Draft again. |
| `app/add-business/_components/quick-start/SiteImportStep.tsx` | Read My Site and Use These go through `callAction`. A drop shows the message in the step's own error line. |
| `app/error.tsx` (new) | A friendly fallback for every page below the root layout, so no page goes blank again (32 files use the same `startTransition(async …)` pattern). The header and footer stay. A drop reads **Your Connection Dropped**, "Check your signal, then try again."; anything else reads **Something Didn't Load**, "Try again, or head home. If it keeps happening, we've been told." Buttons: **Try Again** (Next 16's `retry()`) and **Go Home**. Real errors are reported to Sentry; drops are not. It uses the 404 page's look. `global-error.tsx` now only covers the root layout itself. |
| `tests/call-action-356.test.ts` | The drop matcher (and that a real `TypeError` bug is not a drop); `callAction` passes results through, turns a drop into the connection message without reporting it, and reports anything else; a guard that no `/add-business` component awaits a `*Action(` call bare; the error page offers Try Again and Go Home and reports real errors only. |

## Checked

- `tsc --noEmit`, `eslint` on the changed files, and the full unit suite: 375 files and 7,290 tests pass.
- **Browser, local, staging data, 390×844, signed in as the e2e owner.** A finished Quick Start draft is placed on the phone, and every non-GET request is aborted in the browser, so nothing reaches staging.
  - **This branch:** Save My Draft shows "We couldn't reach The BLACQList. Check your connection and try again." The owner stays on the step, with no error screen and no page errors.
  - **Old Save My Draft code, with this branch's `app/error.tsx`:** the page shows **Your Connection Dropped** with Try Again and Go Home, and the header and footer stay. Before this branch, the same run left the blank "Application error" screen.

## Not Changed

- **A retry after a drop can, rarely, make a second draft.** That happens if the drop came after the server saved the draft and before the answer reached the phone. This was already true of a reload. Drafts stay private until the owner sends one for review.
- **Other `startTransition(async …)` callers keep their code.** They now land on the friendly fallback instead of a blank page. Wrap them in `callAction` when one shows up in Sentry.
- **Drops are not counted anywhere.** They are the visitor's connection, not the site, so Sentry stops paging on them. Real errors still page.
