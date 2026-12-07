# Ticket 332: Cue Examples Without "Black-owned" + New Bar Label

**Status:** Merged #481 `84e9e5cd` 2026-12-07 (founder OK inside the freeze). Prod `dpl_EvDdwCF1QiteXwdUJ7PMJFwzLNoK` Ready. Copy only, no migration.

## Why

The founder on 7 Dec, looking at the home search bar: "For the ask Cue, we don't need to say "Black-Owned" produce. We can just say produce."

On the merge OK the founder added: "make sure this is the case for all pre-generated/autofilled suggestions (Like "How do I switch to Black-Owned bath products" > "Where can I find a complete set of bath products?")".

Then: "Tell Us What You're Looking For > "What can we help you find?"". Title Case per the sitewide rule (2026-11-14) for the visible label; screen-reader names stay in sentence form.

Every listing on The BLACQList is assumed Black-owned (same call as the card pills, 2026-10-16), so the word adds nothing to an example ask.

## What Changes

| Where | Change |
|---|---|
| `lib/assistant/examples.ts` | "Who sells Black-owned produce in Chicago?" → "Who sells produce in Chicago?"; "How do I switch to Black-owned bath products?" → "Where can I find a complete set of bath products?" (founder's wording). Shown as placeholder text on the home bar and as example asks in the Cue panel. |
| `components/home/AiGuide.tsx` | Home bar label "Tell Us What You're Looking For" → "What Can We Help You Find?" |
| `components/nav/HeaderSearch.tsx` | Header search panel title "Tell us what you're looking for" → "What Can We Help You Find?"; the search button's and form's screen-reader names → "What can we help you find?" |
| `docs/blacqlist/tickets/331-types-refresh.md` + index | Status: Merged #480 `982e1f7e` (standing order: fold into the next real PR). |

## Checks

- Sweep of every pre-written suggestion: `EXAMPLE_ASKS` is the only fixed list of suggested asks. Nothing else (Quick Bar, search strip, Search Assist, placeholders a visitor sees) says "Black-owned". Cue's AI replies and follow-ups already drop owner and identity words (`lib/ai/cue/prompt.ts`, "never mention identity, ownership").
- No test or other code names the old wording; `tests/cue.test.ts` checks the list by position only.
- The ask still names a need (produce) and a city (Chicago), so Cue answers it as before (148/169 criteria).

## Left As Is

- Page descriptions, legal text, emails and headings that say "Black-owned": they describe the site, they aren't suggestions.
- The admin-only guide form placeholder "Your insider guide to Black-owned Atlanta" (only admins see it) and the creator bio example in Add Your Page (it describes the creator's content).
- The site tour question "Do you own a Black-owned business?" and its "I support Black-owned businesses" answer: a question about the visitor, not a suggested search.
- Older ticket docs (148, 169) that quote the old ask as a test case: historical record.
