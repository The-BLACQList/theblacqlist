# Ticket 367: One Thing Today

**Phase:** V1.5 · **Priority:** P2 · **Status:** In progress, `staging/shop`
**Depends on:** 253 (Business Home, Needs You, the page checklist), 310 (photo tips).
**Gates:** behind `FEATURE_HABITS`. Ships to `staging/shop` and reaches production with the Shop.
**Decision record:** founder, 2026-12-15: habit scope "Above + Weekly Edit", which includes One Thing Today. Plan: `docs/blacqlist/product/habit-plan.md`, B5.

## Why

Business Home says what is waiting. On a quiet day that is nothing, and the owner has no reason to look again tomorrow. One small, useful step a day gives them one.

## Scope

- **`oneThingToday`** (`lib/dashboard/oneThing.ts`, pure). It picks one of these, rotating by day:
  - the first undone step on the page checklist, with a line on why it helps (links to Edit);
  - **Post an Update**, when posts are on, the plan can run one, and nothing is live or scheduled (links to Posts);
  - a **Photo Tip** from `PHOTO_TIPS`, a different one by day (links to Photos).
  It is never empty. There are no scores, streaks or counts.
- **Business Home:** a One Thing Today band at the top of Needs You (`components/dashboard/home/NeedsYou.tsx`). One extra read when posts can run: does the page have an active post. A failed read leaves the post suggestion out.

## Tests

- `tests/one-thing-today-367.test.ts`:
  - a photo tip when nothing else is waiting, a different tip on another day;
  - it rotates through the step, the post and the tip;
  - the first undone step, never a later one;
  - the post suggestion needs the plan and no active post;
  - the copy is Title Case and has none of the banned words;
  - it is behind the flag and sits on top of Needs You.
