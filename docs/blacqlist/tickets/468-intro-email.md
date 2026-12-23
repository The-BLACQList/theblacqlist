# Ticket 468: Intro Email

**Phase:** V1.5 · **Priority:** P2 · **Status:** Not started
**Depends on:** 466.
**Branch:** main.
**Gates:** GATE-COMMS. The email copy and the switch need the founder's OK before the merge.
**Flag:** `FEATURE_GROW_NETWORK`.
**Decision record:** founder, 2026-12-22, Grow Your Network ([plan](../product/grow-your-network-plan.md)): B, Need Tabs, plus picks 2–6. Board: https://claude.ai/artifact/WZCBCZLpcCUCbuCCpVb8xP

## Why

An owner who rarely signs in would never see an intro. One short email tells them it's there.

## Scope

1. **One email per intro received,** sent from the page's name: "{Page} Wants to Talk About {Kind}", with Open Intro. No note text in the email.
2. **It counts toward the 2-a-week alert cap.** A capped intro still waits in the inbox.
3. **Its own switch** in email settings, on to start, with an unsubscribe link in the email.
4. **Not Now, Report or Stop Intros** before the email sends cancels it.

## Code Facts (main at 08fd0d30)

- `lib/notify/kinds.ts`: `NOTIFY_PREFS`, `SEND_KINDS`, `PREF_FOR_KIND`, `CAPPED_KINDS`, `ALERT_CAP = 2`, `CAP_WINDOW_MS` (7 days). Add a `partner_intro` kind and pref.
- `lib/notify/send.ts` checks the cap. A failed read says no.
- Templates: `lib/email/templates`.

## Build Rules

From the plan: 3, 7.

## Done When

- A third alert-style email in 7 days is not sent.
- The switch turns it off.
- The founder has OK'd the copy.
