# Ticket 333: Email Logo on Main

**Status:** Merged #482 `05fe8e0d` 2026-12-07. One image added, no code change, no migration.

## Why

The launch emails E1–E4 load their logo from `https://theblacqlist.com/brand/blacqlist-lockup-email.png`. That file was only on the launch-email branch (`fix/launch-emails-national`, off `feat/prelaunch-waitlist`), so on prod it returned 404 and E1 (Thu 10 Dec) would show a broken image. The founder on Mon 7 Dec, inside the merge freeze: "add the email logo now".

## What Changes

| Where | Change |
|---|---|
| `public/brand/blacqlist-lockup-email.png` | Added, byte-for-byte the file from `fix/launch-emails-national` (440×152 PNG, 4,902 bytes). Nothing links to it from the site. |
| `docs/blacqlist/tickets/332-cue-produce-example.md` + index | Status: Merged #481 `84e9e5cd` (standing order: fold into the next real PR). |

## Checks

- After merge, `https://theblacqlist.com/brand/blacqlist-lockup-email.png` returns 200 with `image/png`. Static files under `/brand/` are served past the Launching Soon gate.

## Left As Is

- The email templates stay on the launch-email branch; only the image moves to main.
