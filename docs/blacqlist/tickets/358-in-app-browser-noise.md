# Ticket 358: Facebook's In-App Browser Errors Stay Out of Sentry

**Status:** DONE. Merged #508 `eb5e86dd` 2026-12-10, prod deploy Ready 23:37Z, main CI green. Code only, no migration. Visitors don't see a change.

## Why

On 10 Dec at 23:19 UTC Sentry raised a new issue on /discover (search "Atlanta ga"): `Error: Error invoking postMessage: Java object is gone`. It came from the Facebook app's built-in browser on an Android phone (Motorola g stylus 5G, Android 12, Facebook 589).

It isn't The BLACQList's error:

- The frame that threw is `sendDataToNative` in `app://navigation_performance_logger_android`. That is a script the Facebook app injects into every page it opens, to report page speed back to the app.
- It talks to the app through a Java bridge. When the app closes that bridge while the page is still open (the visitor backs out or the app is sent to the background), the script throws.
- The one frame in our bundle is Sentry's own event-listener wrapper (mechanism `auto.browser.browserapierrors.addEventListener`), which is how the script's error got caught. None of our code is in the stack.

We can't fix Facebook's script, and each new Android Facebook visit can raise it again. If it stays, it trains everyone to ignore new-issue alerts.

## What Changes

- New `lib/observability/sentry-noise.ts`, `isInAppBrowserNoise(event)`. An event is dropped only when:
  - the frame that threw it is in an injected in-app-browser script (`app://navigation_performance_logger…`), or
  - its message is the Android Java-bridge one ("Java object is gone"). Our code has no Java bridge.
- `instrumentation-client.ts`: `beforeSend` drops those events, then runs `scrubPii` on everything else as before.
- Server and edge Sentry configs are unchanged (the script only runs in the browser).

## Checks

- `tests/sentry-noise-358.test.ts`, 6 tests:
  - the real event's stack and message are dropped;
  - any error thrown inside the logger script is dropped;
  - the Java-bridge message is dropped without a stack;
  - an error thrown in our own code is kept, even with the logger lower in the stack;
  - ordinary errors ("Load failed") and events with no exception are kept;
  - the client init calls the filter before `scrubPii`.
- `tests/sentry-scrub.test.ts` still passes; `tsc` and `eslint` clean.
- **After merge:** the founder resolves the Sentry issue. If it comes back on a release at or after this one, the filter missed a shape and the ticket reopens.

## Not Changed

- Other in-app browsers (Instagram on iPhone, TikTok) are not filtered until one shows up in Sentry. Adding a rule is one line in `INJECTED_SCRIPTS`.
- Sentry's inbound filters in the Sentry dashboard are not touched; this lives in the code so it is reviewed and tested.
