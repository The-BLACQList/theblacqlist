# Ticket 444: Tune Your Discover and Six New Interests

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #696 `f0f7b37a`, 2026-12-22; switch off in production
**Depends on:** 443.
**Branch:** main.
**Gates:** none. No migration.
**Flag:** `FEATURE_DISCOVER_FOR_YOU`. The six new interests also show in sign-up and on My Account, so they are behind the flag there too.
**Decision record:** founder, 2026-12-22, Personalized Discover ([plan](../product/discover-personalized-plan.md)): For You, Then More; City Rows for visitors. Board: https://claude.ai/artifact/AUT17ScizUZJCXctb5QYWa

## Why

Most members have no saves, so interests are the fastest way to a page that fits. Today's ten interests leave out some of our biggest categories.

## Scope

1. **Tune Your Discover.** One line of chips that scrolls sideways, for members with fewer than 3 interests. The rows change from the first tap.
2. **It stays open while they tap.** It folds on their next visit once they have 3. On desktop it takes the category chips' place until then.
3. **The interests part of the place line.** "Food & Dining, Beauty & Grooming · Edit". The whole part is one button and opens the chips. More than two interests show two names and a count. When the names don't fit, as at 320, it shows the count alone: "2 Interests · Edit".
4. **Six more interests,** after the first ten: Arts & Culture, Agriculture & Sustainability, Home & Living, Healthcare, Books & Publishing, Legal & Financial.
5. **Desktop category chips.** Their interests come first, marked with a heart that has spoken words.
6. **Arrows on desktop.** A next and a back arrow on the chip line, each with a spoken name. An arrow with nowhere to go is not shown, so the back arrow appears once the chips have moved.

## Code Facts (main at 3a5d1581)

- `ONBOARDING_INTERESTS` in `lib/onboarding/interests.ts` is the one list. Every slug must be a top-level category. The six are `arts-culture`, `agriculture-sustainability`, `home-living`, `healthcare`, `books-publishing` and `legal-financial`, all in `supabase/seed.sql`.
- `parseInterests` is strict: one unknown slug rejects the whole list. Reading and saving must accept all sixteen even with the flag off, or a member who picked a new one can't save after a rollback. Only the choices shown depend on the flag.
- Interests live in the sign-in account's metadata, so nothing migrates.
- The list is also used by sign-up (`OnboardingFlow.tsx`), My Account's Tune (`TuneChips.tsx`), the weekly picks and the weekly email job. Three tests count on it: `account-tune-picks-387`, `discover-tabs` and `onboarding-saves`.
- `setInterestsAction` refuses unless `accountForYou` is on. Let it pass for this flag as well.
- Saving interests rewrites the sign-in cookies, which makes Next redraw the page. Ticket 433 fixed chips vanishing mid-tap for this reason; keep the chips mounted.
- `TuneChips.tsx` has the old look, with gold text and 6px corners. Reuse its saving logic, not its styling. `interestSummary` writes "A, B +N".

## Build Rules

From the plan: 8, 10, 13–15.

## Done When

- With the flag off, sign-up, My Account and `/discover` give the same HTML as main, and a saved new interest still saves and reads.
- Three quick taps in a row all save, the chips stay put, and focus stays on the last chip.
- A failed save puts the chip back and says so.
- The rows update after a tap without moving the chips.
- Sixteen chips fit sign-up at 320 with no sideways page scroll.
- By keyboard, every chip can be reached without the arrows.

## Results (2026-12-22)

Checked on local dev with staging data, as the staging test member, at 320, 390 and 1280.

- **Three quick taps:** all three saved. The chips didn't move, focus stayed on the last one, and the rows changed to For You.
- **A failed save:** the chip goes back and the page says "That didn't save. Please try again."
- **Keyboard:** Tab reaches all sixteen chips in order, and each one lands fully inside the line.
- **Sign-up:** sixteen chips, no sideways scroll at 320.
- **Known, also on main:** on some reloads the footer shows for a moment before the list loads. The rows don't change this.
- **Not checked:** a real phone, VoiceOver.
