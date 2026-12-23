# 469: Hours show in full on phones

**Founder, 22 Dec 2026:** "fix it" (the opening and closing times cut off on the phone hours screens).

## What was wrong

Two time fields sat side by side in less room than the text needs, so AM and PM were cut off. Measured in Chrome on `f5bed7de`:

| Screen | Width the text needs | Cut off at |
|---|---|---|
| Special Hours | 148px | 360 and 375 (no room to spare at 390) |
| Weekly hours | 136px | 359, 360 and 640 |

449 had already moved the weekly times to a line of their own, which fixed them at 375 and up on phones.

## What changed

- **Weekly hours:** under 390px each time takes its own line, named Opens and Closes. From 640px each field is 144px wide, up from 128px.
- **Special Hours:** under 400px Opens and Closes stack.
- No change to saving, the hours data or the public page.

## Checks

- Both screens measured in Chrome at widths from 320 to 1280, with the longest times.
- Tests: `signed-in-finish-event-449`, `signed-in-owner-tools-423`.
- Safari and a real phone were not checked.
