# Ticket 383: My Account in the New Order (H6)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #603 `d0c2edeb`, live 16 Dec
**Depends on:** 379, 380, 381, 382.
**Gates:** behind `FEATURE_ACCOUNT_HOME`, which is on in Production since 16 Dec, so this goes live on merge. Members only; owners keep the order they had. No migration, no email.
**Decision record:** founder, 2026-12-16 (My Account workshop): "reorder the page". Plan: `docs/blacqlist/product/account-home-plan.md`, ticket H6.

## Why

The page still opened on lifetime numbers and showed two "claim your business" prompts to people who don't own one. The new blocks belong at the top, and the page shouldn't wait on its slowest reads.

## What Changes

**1. The order, for members**
1. Greeting: "Welcome Back, {name}." and the pending-claim notice. The numbers move out.
2. This Week Near You.
3. Since You Last Came beside Pick Up Where You Left Off.
4. Recently Saved.
5. Activity and Contributions, with the numbers as one line above them.
6. The Collective (Soon).
7. Settings, Sign Out.

Owners keep today's order, with the numbers in the greeting and Your Business.

**2. One claim prompt**
- The big claim card is gone for members. The menu's Own a Business? card stays, and Contributions gains the row "Own a Business? Claim Your Page", so phones (where the menu is folded away) still have a way in.

**3. Faster**
- This Week Near You and Since You Last Came stream in behind their own Suspense boundaries with skeletons. The greeting and the rest of the page don't wait for them.
- The menu's data is read once per view (`getShellData`, React `cache()`). The overview takes its counts and pages from it, so it no longer counts saves and reviews, or lists the member's pages, a second time.
- The city, zone, saves and interests that both new blocks need are read once (`lib/account/memberReads.ts`).

## Tests

- `tests/account-order-383.test.ts`: the member and owner orders; Suspense around both blocks; one claim prompt; the numbers line; counts from the menu's data; Title Case greeting; both blocks use the shared reads; the week block carries the Weekly Edit offer only when it has no cards to carry it; Since You Last Came only for members, with the visit moved after the response; the empty pair leaves no gap.
- `tests/signed-in-shell.test.ts`: both layouts use `getShellData(user)`.
