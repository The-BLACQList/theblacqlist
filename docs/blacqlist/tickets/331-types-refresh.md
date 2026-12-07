# Ticket 331: Types Refresh for C-05 ⑤

**Status:** Merged #480 `982e1f7e` 2026-12-07 (founder OK inside the freeze, for C-05). Prod `dpl_7mh9LXKu8wTmkZ3sPvsyA11KqBkb` Ready. Types only, no migration, no runtime change.

## Why

Launch blocker ⑤ (`.claude/rules/launch-readiness.md`) is green only when `lib/supabase/types.ts` is the plain output of `supabase gen types typescript --project-id <prod> --schema public`, regenerated after the last migration. The D-1 C-05 re-run on Mon 7 Dec found a diff of 5 functions against prod. All 5 come from `20261214000000_search_match_first.sql` (ticket 317, merged 3 Dec), whose PR did not regenerate the types:

- `build_listing_search_vector`
- `listing_cuisine_text`
- `search_name_key`
- `search_query_name_key`
- `search_unaccent`

No app code calls any of them; they run inside SQL. So nothing was broken at runtime, but ⑤ reads red until the file matches prod.

## What Changes

| Where | Change |
|---|---|
| `lib/supabase/types.ts` | Replaced with the generator's output against prod (17 lines added, nothing removed). Never hand-edited. |
| `docs/blacqlist/tickets/329-collective-spotlight.md` + index | Status: Merged #477 `4f45f14e` (standing order: fold into the next real PR). |

## Checks

- After the change, the typegen diff against prod is 0 lines.
- `npx tsc --noEmit` clean. Unit suite: 358 files, 7058 tests pass.

## Left As Is

- No CI step that fails when types drift from prod. Worth adding after launch; not a launch blocker.
