# Ticket 466: Let's Talk

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 464, 465.
**Branch:** main.
**Gates:** GATE-DATA (`partner_intros`, applied to production before the merge). `FEATURE_MESSAGING` must be on in production before the flip.
**Flag:** `FEATURE_GROW_NETWORK` and `FEATURE_MESSAGING`.
**Decision record:** founder, 2026-12-22, Grow Your Network ([plan](../product/grow-your-network-plan.md)): B, Need Tabs, plus picks 2–6. Board: https://claude.ai/artifact/WZCBCZLpcCUCbuCCpVb8xP

## Why

A pick is only useful if it can turn into a conversation. The inbox can already carry a message from one page to another, so an intro is a first message with a little structure.

## Scope

1. **The Let's Talk sheet,** as board v2: What's It About? chips (Supplies, Your Services, Carrying Your Goods, Teaming Up; a tick shows when picked), Your Note with the starter note for that chip, a 500-character count, Send and Cancel.
2. **The four starter notes** from the board, with the sender's page name filled in.
3. **Send** starts a conversation sent as the owner's page (`customer_listing_id`), so it lands in the other owner's Businesses tab. It also writes a `partner_intros` row: from page, to page, kind, conversation, status, time.
4. **Limits** (plan call 9), checked on the server: 5 a day from one page, and one open intro between two pages. Over the limit, the sheet says why and offers no Send.
5. **The card after sending** shows Intro Sent · {date}.
6. **The receiving owner** sees New Intro · About {kind}, then Reply or Not Now. Not Now closes it quietly ("Not Now closes it. They aren't told."). Report and Stop Intros are on every intro. Stop Intros turns off Take Intros for their page.
7. **Reports** go to the admin queue with the existing reasons.

## Code Facts (main at 08fd0d30)

- `lib/messaging/rules.ts`: `ownerInboxTab` returns `businesses` when `customer_listing_id` is set. `inboxPlacement` and `matchesPageFilter` sort threads. `reportPriority` orders reports.
- Migration `20261113000003_messaging_send_as.sql` added `customer_listing_id`.
- `FEATURE_MESSAGING` (`messaging` in `lib/env.ts`) is on in Preview and off in Production unless set; production needs migration 20261113000002.
- Pages: `app/dashboard/messages/{page, [conversationId], settings}`.

## Build Rules

From the plan: 2–5, 7, 11.

## Done When

- An intro from a staging test page arrives in the other test page's Businesses tab, with its kind.
- The sixth intro in a day and a second open intro to the same page are both refused by the server, not only the button.
- Not Now, Report and Stop Intros each work, and the sender sees no change after Not Now.
- Live test sessions are on staging only and revoked afterwards.
- The migration is on production before the merge.
