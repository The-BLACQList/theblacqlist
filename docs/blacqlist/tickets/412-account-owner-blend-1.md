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
   - **Photo slot:** the page's cover photo. With no cover, the slot shows "No Cover Photo Yet", the O1 bar ("Your Page · {done} of {total} Done") and Add a Cover Photo, linked to `/dashboard/pages/{id}/edit#photos`.
   - **One Thing Today:** eyebrow "One Thing Today · {Page}", the item, why, the button and Why This Tip?.
   - **This Week vs Last:** three numbers from 411.
3. **Then, When You Have Time:**
   - The other Needs You items, each linked to its area page (Messages, Receipts, reviews).
   - A Your Page block: `PageToDoList` (408) with every open item linked to its edit card, done items below. No guessing what's left (founder, 12-19).
   - Ends with "That's everything for today." and a Business Home link.
4. **The member half:** Found for You and More Finds (409).
5. **Your Account rows,** with Business Home ("1 Page" or "{n} Pages").

**Pages:** with several pages, the card uses the page picked by `pickPageId` and the existing page switcher.

## Off Switches

- **Hide Setup Checklist** (Business Home) hides O1.
- **Weekly Snapshot** hides O2 on /account. Business Home keeps the numbers.

## Done When

- e2e covers an owner with and without a cover photo.
- Every to-do row on the page is a link that opens the right edit tab (no plain-text to-dos).
- With the flag off, the old owner page is unchanged.
- The member pages are unchanged.

## Creative Notes (v2 review, 12-19)

Source: Creative review notes, `creative-studio/projects/blacqlist-my-account/reviews/2026-12-19-r3-v2-notes-for-software.md` (12-19). Folded in as build requirements; DR-012/013/014 stay PROPOSED until Creative confirms.

- **B1 No cover photo (proposed DR-014):** the cover slot is drawn from type (`TypeLedFind` style), never a grey panel. One primary button per card: Reply stays primary, Add a Cover Photo is an amber link. The strip's height is capped on phone.
- **B2:** in None mode, drop "Members see a map card until you do". Any line about what members see follows what the page can actually show.
- **D3 (proposed DR-013):** an off switch hides its mechanic everywhere: turning off the Weekly Snapshot hides the O2 numbers on My Account too, not just the alert.
- **D2 (proposed DR-013):** owner alerts share the 2-a-week cap.
- **Can follow:** One Thing Today on the dark treatment, so owners keep C's one dark moment.
