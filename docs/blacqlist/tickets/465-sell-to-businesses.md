# Ticket 465: Sell to Businesses and Take Intros

**Phase:** V1.5 · **Priority:** P1 · **Status:** Not started
**Depends on:** 463.
**Branch:** main.
**Gates:** GATE-DATA. A migration (two columns on `listings`), applied to production before the merge.
**Flag:** `FEATURE_GROW_NETWORK`.
**Decision record:** founder, 2026-12-22, Grow Your Network ([plan](../product/grow-your-network-plan.md)): B, Need Tabs, plus picks 2–6. Board: https://claude.ai/artifact/WZCBCZLpcCUCbuCCpVb8xP

## Why

Production has no pages with the Supplier role, so Supplies stays thin until owners can say they sell to businesses. And every owner needs a way to turn intros off.

## Scope

1. **Sell to Businesses.** A yes/no choice in Edit Page. Yes adds Supplier to the page's extra roles and asks "What Do You Supply?" (up to 80 characters, for example "Shea butter, wholesale"). No removes it. Shown only where the category allows Supplier (plan call 8).
2. **What they supply** shows in the reason line when they are picked under Supplies, cut to fit 48 characters.
3. **Take Intros From Businesses.** A private switch in Messages settings, on to start. Off: Let's Talk becomes View Page only, for everyone. It never shows publicly.
4. **The migration:** `listings.supplies_text text` (80-character check) and `listings.takes_intros boolean NOT NULL DEFAULT true`.
5. **Open to Partnerships stays** as it is (plan call 7). Its help text adds one line: "This shows on your page. To get intros from businesses, see Messages settings."

## Code Facts (main at 08fd0d30)

- Roles: `listings.primary_level` and `extra_levels`. `validateLevels` in `lib/listings/levels.ts` checks extras against the category; the database does not.
- `components/dashboard/LevelSection.tsx` is the Your Role editor. It hides when the category allows one role.
- `components/dashboard/PartnershipSection.tsx` sets `open_to_partnerships`.
- Messages settings: `app/dashboard/messages/settings/page.tsx`.

## Build Rules

From the plan: 3, 7, 11.

## Done When

- Yes and No both save, and the role shows on the page.
- An owner whose category has no Supplier role never sees the choice.
- Intros off hides Let's Talk on every card that points to that page.
- The migration is on production before the merge.
