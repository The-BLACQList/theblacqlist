# Ticket 420: Signed-In Refresh, Member Settings, Notifications and Messages

**Phase:** V1.5 · **Priority:** P1 · **Status:** Built, waits for the founder's OK
**Depends on:** 418.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_SIGNED_IN_REFRESH`.
**Decision record:** founder, 2026-12-20, Signed-In Refresh: M1 for members and owners, C Ops Calm for admin, cool ground everywhere ([plan](../product/signed-in-refresh-plan.md)). Board v3: https://claude.ai/artifact/TnZi1eCgwcD2iqAseFUouy (version 1797784243-4625)
**Creative:** Creative v3 check: nothing blocks the build (`creative-studio/projects/blacqlist-signed-in-refresh/reviews/2026-12-20-signed-in-v3-verification.md`). DR-001 to DR-008 stay PROPOSED, so this ticket is not marked as matching Creative.

## Why

Settings and Messages use the Settings and Forms template and the Inbox template.

## Scope

1. Settings, Notifications and Messages Settings move to `FormSection`: hints under labels, Optional marks, one error style, switches with `role="switch"`.
2. Messages and the thread use the Inbox template. The fixed first column stacks on phone (T03). Link names start with their visible words (W02).
3. The composer field gets the programmatic name "Message" (v3 note d).

## Build Rules

From the plan's numbered rules: 13, 16–19, 25–31.

## Done When

- With the flag off, screenshots of every touched page match the before shots.
- With the flag on, every touched page matches board v3 at 320, 390 and 1440, in Filled, Thin and Empty, with no sideways scroll, nothing under 12px and targets of 44px or more.
- The test-bound wording and the source-reading unit tests in the plan still pass.
- A walk kit `qa/walk-420-…` covers phone and desktop.

## As Built (2026-12-21)

All of it is behind `FEATURE_SIGNED_IN_REFRESH`. With the flag off, each page keeps today's components and markup.

**Pages**

| Page | New look | Flag off keeps |
| --- | --- | --- |
| `/account/settings` | `SettingsView`: Profile form, Receipt Emails, Privacy, a Notifications link, Delete Account | `AccountSettingsForm` and its sections |
| `/account/notifications` | `NotificationsCard` and Receipt Emails on kit switches | `NotificationSwitches` |
| `/account/messages` | `MessagesView`: the list, or No Messages Yet with Find a Place | `ConversationList` |
| `/account/messages/[id]` | `MessagesView` with `InboxThread`: the list beside the thread from 1024px; below it the thread alone, with All Messages to go back | `ThreadView` |
| `/dashboard/messages/settings` | `InboxSettingsView`: Your Pages, Postings, Saved Replies, Blocked | `InboxSwitch`, `SavedRepliesManager` |

**New parts**

- `components/signed-in/member/SavingSwitch.tsx`: a kit Switch that saves on flip and flips back with a message if the save fails.
- `components/signed-in/member/SettingsView.tsx`: the settings and notifications sections.
- `components/signed-in/inbox/`: `InboxList`, `InboxThread`, `Composer`, `MessagesView`, `InboxSettingsView`.

**Changed shared parts** (defaults unchanged)

- Kit `Switch` takes a `testId`.
- `ReportDialog` gains `kit` and `kit-inline` triggers and a `triggerLabel`.
- `BlockButton` gains a `kit-link` variant and a `name`, so repeated actions say who they are for (rule 19).
- `InboxSwitch` exports its default hint.

**How it meets the rules**

- **Forms (25–27):**
  - Hints sit under their labels, and there are no placeholders on settings fields.
  - Bio and Website say Optional. Display Name does not, because reviews show it.
  - On a failed save, an error summary at the top links to each field and takes focus.
- **Switches (28):** every switch is a kit Switch (`role="switch"`, `aria-checked`, the whole row is the target). The `progress-switch` test id is kept for e2e 413.
- **Inbox:**
  - Rows are type-led, with no avatars. Unread is an ink dot plus the word "Unread" for screen readers.
  - The open row is a tint with a 3px ink edge and `aria-current="page"`.
  - Bubbles: theirs on the inset grey, mine in ink.
- **Composer:** the field is named "Message", with the placeholder "Write a Message". Ctrl or ⌘ + Enter sends.
- **Repeated actions (19):** they carry their item, for example "Report, Corner Store", "Delete, Hours" and "Unblock, Jasmine R.".

**Build calls** (not on the board)

- On `/account/messages` at desktop width, the right column says Choose a Conversation instead of opening one. Opening one would mark it read without the member reading it.
- Inbox Settings is the owner page in this ticket. The owner inbox list and thread are ticket 425.

**Known, not fixed here**

- The owner dashboard frame keeps its white ground until the owner tickets (421+).
- Inside the site-wide Report dialog, the legends are 12px and the Send button is still gold.

**Checks**

- **Tests:** `tests/signed-in-member-settings-inbox-420.test.ts` (20 tests).
  - Each page has a flag branch and keeps its old parts.
  - The new files have nothing under 12px and no gold.
  - The form, the switches, the list, the composer, and the empty and error states are all checked.
  - Full vitest, tsc and eslint pass.
- **Walk:** `qa/walk-420-2026-12-21` (local `:3420`, staging data, test accounts).
  - **Flag on: 49 checks pass.**
    - Empty, Thin and Filled at 320, 390 and 1440, for the member's 4 pages and the owner's Inbox Settings: one h1, no sideways scroll, nothing under 12px, targets of 44px or more.
    - The profile error summary takes focus, and nothing is saved.
    - The thread layout works on phone and desktop.
    - ⌘+Enter sends, the box clears, and the new bubble shows.
    - An inbox switch flips, then flips back, and the save is checked.
  - **Flag off:** all 5 pages render the same HTML as main. React's server-action ref number is masked: it shifts with the module graph, not the markup.
  - **Clean-up:** every seeded row was removed, and the owner's inbox was closed again.
