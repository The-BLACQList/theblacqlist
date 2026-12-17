# Ticket 387: Tune Your Picks (My Account Round 2)

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged (#610 `5cc2bbdc`)
**Depends on:** 385 (picks engine: the "You Like {Interest}" reason), 386 (the picks on the page).
**Gates:** `FEATURE_ACCOUNT_FOR_YOU`, on top of `FEATURE_ACCOUNT_HOME`; members only. It is on in Preview and off in Production until the founder says yes. No migration: interests stay in `user_metadata.interests`, the key onboarding writes.
**Decision record:** founder, 2026-12-16, My Account visual workshop (https://claude.ai/artifact/TEQgeEpuGkTaZFA8zbhQ5K): "show picks until 3 are selected".

## Why

Most members skipped the interests at onboarding, so their picks are all generic. A row of chips right under the picks lets them say what they like in a few taps, and the picks follow.

## Scope

- **`components/account/forYou/TuneChips.tsx` (client):**
  - All ten onboarding interests as chips; the ones already on are pressed.
  - One tap saves; there is no Save button.
  - A count shows "n of 3 Picked".
  - A failed save puts the chip back and says so.
  - At three: "Saved. Your picks now follow what you like." with **See Your New Picks**, which refreshes the page. The picks then follow the new interests, and Tune steps away.
- **`lib/actions/account/setInterests.ts`:**
  - Saves the whole list. It is strict (`parseInterests`: one unknown slug rejects it) and goes through the member's own session (`auth.updateUser`).
  - It is closed with the flag off.
  - There is no revalidate, so the chips don't vanish mid-tap. Next runs a client's actions one at a time, so the last tap wins.
- **`toggleInterest`** in `lib/onboarding/interests.ts`; `TUNE_UNTIL = 3` in `lib/account/picks.ts`, so the server page can read it.
- **On the page:** right under the picks, only while the member has fewer than 3 interests.

## Tests

`tests/account-tune-picks-387.test.ts`:
- the action saves the whole list once each, and can clear it;
- an unknown interest, flag off or signed out: nothing is written;
- a failed save says so;
- the toggle;
- the chips: all ten, the saved ones pressed, the count, and the offer at three;
- on the page: under the picks, only under 3.

## Next

388: Your Places, Updated (saved places with live labels; retire Since You Last Came and Recently Saved under the flag).
