# Ticket 445: Visitors

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged #697 `afd3aa21`, 2026-12-22; switch off in production
**Depends on:** 443.
**Branch:** main.
**Gates:** none. The cookie wording is in 441. No migration.
**Flag:** `FEATURE_DISCOVER_FOR_YOU`.
**Decision record:** founder, 2026-12-22, Personalized Discover ([plan](../product/discover-personalized-plan.md)): For You, Then More; City Rows for visitors. Board: https://claude.ai/artifact/AUT17ScizUZJCXctb5QYWa

## Why

Most first visits are signed out. The founder picked City Rows, so a visitor gets something local before making an account.

## Scope

1. **No city yet.** A Pick Your City box above the list: one question, the city choices and Use My Location. No rows, and no guess.
2. **With a city.** The place line, In {City} and New in {City}.
3. **The sign-up line,** after the rows: one sentence and one button. It says what an account adds, which is interests and saves.
4. **When a city has nothing new.** In {City} stays, and New is left out.
5. **After sign-up or sign-in.** The city from this visit still applies. For a new account it is offered as the home city, not saved silently.

## Code Facts (main at 3a5d1581)

- 441 adds the cookie, the city sheet and the failure messages. Use the same parts here.
- Sign-up asks for a home city through `setOnboardingRole.ts` and `saveHomePlace`, which needs a Census place id.
- Search engines read `/discover` signed out with no cookie. They get the box and the full list, so the list must be in the first HTML.

## Build Rules

From the plan: 1–6, 10, 15.

## Done When

- With the flag off, `/discover` signed out gives the same HTML as main.
- A first visit shows no location prompt and no cookie until the visitor picks a city.
- Picking a city shows its rows without a full page reload, and focus moves to the place line.
- Closing the browser clears the city. Checked in Safari and Chrome, noting that a browser set to reopen its last tabs may keep it.
- The full list is in the HTML with scripts off.
- A walk at 320, 390 and 1280 covers: no city, a city, said no to location, and too far away.

## Results (2026-12-22)

Checked in Chromium on local dev with staging data, at 320, 390 and 1280.

- **First visit:** no location prompt and no cookie until a tap.
- **A pick:** the rows appear without a full reload, and focus moves to the place line. The list moves down once, because they asked for the rows.
- **Location:** found, refused and too far away all work. The point was never sent.
- **The cookie:** holds the city's slug and has no end date, so it ends with the browser session. A browser set to reopen its last tabs may keep it.
- **Nothing new:** Chicago and Memphis have nothing new on staging, and show In {City} alone.
- **Scripts off:** the page's HTML holds all 24 places of the first page.
- **After sign-up:** Your City starts with the picked city and a line saying so. Nothing is saved until they go on.
- **Not checked:** Safari, a real phone, VoiceOver.
