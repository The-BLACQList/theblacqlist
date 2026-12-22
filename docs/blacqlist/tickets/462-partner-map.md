# Ticket 462: The Partner Map

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** none.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** none. Data only; nothing reads it until 463.
**Decision record:** founder, 2026-12-22, Grow Your Network ([plan](../product/grow-your-network-plan.md)): B, Need Tabs, plus picks 2–6. Board: https://claude.ai/artifact/WZCBCZLpcCUCbuCCpVb8xP

## Why

What counts as a supplier, a helper, a stockist or a partner for a bakery is a judgment call. It should live in one plain file that anyone can read and change, not in query code.

## Scope

1. **`lib/account/partnerMap.ts`.** For each owner subcategory (falling back to its top category): the supply subcategories, the stockist subcategories and the peer subcategories. Plus one list of business-service subcategories for Business Help.
2. **Cover every subcategory** that has a published place on staging. Where nothing fits a kind, leave it empty and say so in a comment.
3. **The why lines.** For each subcategory, the words for the card: what it supplies ("Local Produce"), what it helps with ("Books and Taxes"), the owner's goods noun ("Bakes"), and the peer line ("Could Team Up on Events and Orders"). Each full why is 48 characters or fewer, in Title Case.
4. **A test** that every subcategory named in the map exists in `supabase/seed.sql`, that a subcategory is never its own peer, and that every why fits 48 characters.
5. **Creative reads the list** of why lines before 464 merges.

## Code Facts (main at 08fd0d30)

- The board's prototype map (kept outside the repo, with the board) covers only 8 owner subcategories and 19 service subcategories. Start from it.
- Subcategories and their top categories are in `supabase/seed.sql`. 225 categories on prod; 138 allow the Supplier role.
- Roles: `lib/listings/levels.ts` (`BUSINESS_LEVELS`, `levelsForCategory`).

## Build Rules

From the plan: pick rules 2, 5 and 8.

## Done When

- Every subcategory with a published place has an entry, even an empty one.
- The tests pass.
- Creative has read the why list.
