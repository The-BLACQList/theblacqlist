# Ticket 219: Saved lists and "Shop this list again"

**Phase:** V1.5 · **Priority:** P2 · **Status:** Built 2026-12-12, PR into `staging/shop` (not main)
**Depends on:** 218
**Amended 2026-11-13 (one cart):**
- **Add list to cart** sits beside Shop this list again, for lines whose chosen item is a seller item. It needs 225.
- A chosen seller item that's no longer purchasable shows "Not available right now" and is skipped, never added.
- The "Since" line also counts "{k} items not available right now".

**Gates:** a migration (GATE-DATA), staging first with a down plan. A Privacy agent pass, and a line in the privacy policy, before it ships: saved lists show what someone buys. Behind `FEATURE_MARKETPLACE_OPEN`.
**Decision record:**
- S7 A (founder, 2026-11-08), a list of lists.
- Q5 A, sign-in only to save a list.
- Founder, 2026-11-07: reordering a saved list is a v1 input.

## Why

Most grocery shopping repeats. Saving a list, and shopping it again, is how Shop becomes the first stop every week.

## Scope

In:
- **Migration** `shopping_lists`:
  - `id`, `profile_id` (FK, CASCADE), `name`;
  - `items jsonb`, an array of `{ text, chosen_kind, chosen_id }`, where `chosen_kind` is `seller` or `directory`. This is only the line text and the item the shopper picked;
  - `repeat_label`, null or `weekly`, and `repeat_day`, 0 to 6 or null;
  - `last_shopped_at`;
  - `last_snapshot jsonb`, holding the matched item ids and store ids at the last shop;
  - `source`, `status`, `created_at`, `updated_at`.
  RLS: owner only. CASCADE on account deletion, with no trigger.
- **Saving.** "Save this list" sits on the 218 results page.
  - Signed out, it shows the drawn state: "Sign in to save this list and shop it again next week. Your 5 items stay right here while you sign in.", with **Create free account**, **Sign in** and **Not now**. The working list survives the sign-in round trip.
- **The page** `/account/lists`, as drawn on S7-A. Every list gets the same weight. Each one shows:
  - its name, the item count, and "last shopped {date}";
  - "Weekly · {day}", when set;
  - a "Since {date}" line: "{n} new options, {m} stores no longer listed", or "No changes since you last shopped it.";
  - **Shop this list again**.
- **The "Since" line costs no Cue call.** It compares `last_snapshot` with current data: approved stockists and listed products added since then for the same lines, and snapshot stores now closed or delisted.
- **Shop this list again** loads the list into the working list and runs 218. It counts against the daily limit.
- **"Reorder a saved list"** in the 215 tray, shown when signed in with saved lists.
- **Rename and delete a list.** Delete needs a confirm.

Out:
- Reminders for weekly lists. Those are GATE-COMMS. "Weekly · Sun" is only a label in v1.
- Shared lists.

## Checks

- Signed out: save, then sign in, and the list is saved with every line.
- One shopper can't read another's list, through either RLS or the API. There's a test for this.
- The "Since" line is right on fixture data: one new stockist and one closed store.
- Deleting the account removes the shopper's lists, and the deletion E2E still passes.
- The delete confirm traps focus and returns it to the list.

## Built (2026-12-12)

Behind `FEATURE_MARKETPLACE_OPEN`: with it off, `/account/lists` and every list route answer 404, and the Saved Lists account link is hidden.

**Migration** `supabase/migrations/20270102000000_shopping_lists.sql` (GATE-DATA). Applied to **staging only**. The prod run waits for go-live.
- **Table** `shopping_lists`: name 1–60 characters, `items` holding 1–30 lines (text plus the chosen item's kind, id and variant: ids only), the Weekly label and day, `last_shopped_at` and `last_snapshot`.
- **CHECKs:** the weekly label and day are written NULL-safe, so a day can't be set without the label or the other way round.
- **Owner only:** RLS read, insert, update and delete. Anon gets nothing.
- **Account deletion:** `profile_id` cascades, with no trigger. `updated_at` is set by the app.
- **DOWN:** `DROP TABLE IF EXISTS shopping_lists;`

**Save This List** sits on Shop My List's results.
- **Signed in:** name the list, then save it.
- **Shopping a saved list again:** the button becomes Update Saved List, which keeps the name and replaces the lines and picks. The saved picks are pre-chosen on the results.
- **Signed out:** the drawn prompt appears, with Create Free Account, Sign In and Not Now.
  - The list waits in this browser's localStorage for 24 hours. Sign-in returns to `/account/lists?save=pending`, which saves it once.
  - The list page isn't re-run, so no extra Cue check is spent.

**`/account/lists`** shows a list of lists, every one given the same weight.
- **Each list shows:** its name, the item count, "Last shopped {date}" and "Weekly · {day}".
- **The Since line** is worked out from the Shop catalog alone, with no Cue call (`lib/marketplace/savedLists/since.ts`).
  - Each line is matched as typed, using Shop My List's scoring. A snapshot of the matches and their stores is taken at save time and again at each shop-again.
  - The new options count new matches plus new stores. "Stores no longer listed" counts snapshot stores that are gone. "Not available right now" counts chosen seller items that can't be bought.
- **Shop This List Again** marks the list shopped, loads it into the working list and opens Shop My List. That check counts against 218's daily limit.
- **Add List to Cart** appears when the cart is open and the list has seller lines.
  - It adds the picked variant, or the first in stock.
  - Unpurchasable lines are skipped and counted, never added.
- **Edit** covers the name and Repeat (No Repeat, or Weekly on a day).
  - It's a label only; reminders stay GATE-COMMS.
- **Delete** opens a Radix confirm that traps focus.
  - Keep List returns focus to Delete.
  - After a delete, focus goes to the page heading.

**The 215 card:** the right column shows Your Saved Lists, then Reorder a Saved List.
- It appears for a signed-in shopper with saved lists only.
- It lists up to 3 lists, with a See Your Lists link.
- The lists are read in the browser, because the Shop home is cached.

**API:** `/api/marketplace/lists` (GET, POST), `/[id]` (PATCH, DELETE), `/[id]/shop` (POST) and `/[id]/cart` (GET).
- 401 signed out, and a rate limit of 120 per 10 minutes per account.
- 50 lists per shopper, with 409 at the cap.
- Every query is filtered to the owner as well as RLS, so another shopper's list answers 404.

**Privacy:** a Saved Lists line is shown in the policy while the Shop is open. It is marked [Needs Privacy agent review before the Shop goes live].

**Tests:**
- `tests/saved-lists-219.test.ts` (26): the input checks, the Since fixture (one new stockist and one closed store gives 1 new option and 1 store no longer listed), the cart skip rule, rows to items, the sign-in hand-off, the copy rules and the routes.
- `tests/migrations/shopping-lists.test.ts` (6): RLS (other shopper, anon), the CHECKs, CASCADE with no trigger, and the re-run and DOWN.

**Go-live:**
- run the migration on prod;
- the Privacy agent pass;
- the account deletion E2E on a Preview with a saved list.

