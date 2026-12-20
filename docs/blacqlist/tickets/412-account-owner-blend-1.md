# Ticket 412: The Owner Page, Blend 1

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 409, 411.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_ACCOUNT_REFRESH`.
**Decision record:** founder, 2026-12-19, My Account round 3: C for members, Blend 1 for owners and sellers, habits G0, G1, O1, O2 ([plan](../product/account-refresh-plan.md)). Board: https://claude.ai/artifact/Q1TEJEJaPuz1Rhbdr3W7Df
**Creative:** Blend 1 recheck pending; its build blockers are added here before work starts.

## Scope

With `accountRefresh` on, owners (`shell.isOwner`) get this order in place of today's page:

1. **Greeting:** light, with one line from their data ("1 review to answer. Your page had a good week.").
2. **Cover card:**
   - **Photo slot:** the page's cover photo. With no cover, the slot shows "No Cover Photo Yet", the O1 bar ("Your Page · 5 of 8 Done") and Add a Cover Photo.
   - **One Thing Today:** eyebrow "One Thing Today · {Page}", the item, why, the button and Why This Tip?.
   - **This Week vs Last:** three numbers from 411.
3. **Then, When You Have Time:**
   - The other Needs You items, plus an O1 row with Continue when there is a cover.
   - Ends with "That's everything for today." and a Business Home link.
4. **The member half:** Found for You and More Finds (409).
5. **Your Account rows,** with Business Home ("1 Page" or "{n} Pages").

**Pages:** with several pages, the card uses the page picked by `pickPageId` and the existing page switcher.

## Off Switches

- **Hide Setup Checklist** (Business Home) hides O1.
- **Weekly Snapshot** hides O2 on /account. Business Home keeps the numbers.

## Done When

- e2e covers an owner with and without a cover photo.
- With the flag off, the old owner page is unchanged.
- The member pages are unchanged.
