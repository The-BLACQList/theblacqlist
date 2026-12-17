# The BLACQList: Website Import, Direction B (Fill Your Page for Claimers)

**Status:** Planned, not built. Written 2026-12-17.
**Source:** `main` at e0e47582, read-only.
**Goal:** Owners use the website import to fill their page. Put it in front of the owners who come (claimers), point to it from the claim email, and count what happens.
**Follows:** ticket 127 (the import), the friction review (`friction-review.md`).

---

## Where We Start

- **The founder, 2026-12-17:** "people are not using the website import to create their page".
- **Prod, last 90 days, counts only:**
  - 3 new business drafts, 0 used the import, 2 submitted.
  - 4 claims, 3 approved.
  - 4 pages with an owner, 0 built from an import.
- **Why, from the code:**
  - The full import only shows on step 0 of `/add-business`. Skip has the same weight as the main button, and once skipped the screen never comes back.
  - Claimers, most owners, get a slim "Import from My Website" bar below notices, the strength meter, drafts and writing help.
  - No door, email or tour stop mentions the import. Onboarding says "add your business from scratch".
  - Nothing records whether the import was shown, started, skipped or failed.
  - Instagram and Facebook disallow every reader in robots.txt (`User-agent: *` / `Disallow: /`), and the import honours robots, so social-only owners get the robots message.

---

## The Visual Workshop and the Founder's Picks (2026-12-17)

- **Workshop:** https://claude.ai/artifact/DVqTNQ144YJ6JnycEuMGTQ
  - Three directions: A Lead With Your Link, B Import for Claimers, C Any Link Works.
  - Copy options for eight doors.
- **Picks:**
  1. **Direction B**, Import for Claimers.
  2. **Ship the fixes:** tracking, two wrong links, Cue help.
  3. Claim email: **"Your Page Is Yours. Fill It In From Your Website."**
  4. Instagram/Facebook: not now ("just the website updates").

---

## Tickets

| # | What | Gate |
|---|---|---|
| 390 | Import tracking: shown, started, succeeded, failed, skipped, per surface; the edit-page read never throws unhandled | Ships on merge (no visible change) |
| 391 | Link fixes (job checklist claim link, resume cards) and owner Cue help for both import places | Ships on merge |
| 392 | Fill Your Page card at the top of the edit page (and the new-page finish page); `?fill=1` opens the import | New flag `FEATURE_FILL_FROM_SITE` |
| 393 | Claim-approved email leads with Fill In My Page; /claim says "Not Listed Yet? Paste your website" | Ships on merge |

- Each ticket: one worktree, one PR to main, the founder's OK before merge. Shop follow-up main → `staging/shop` with `--merge`.
- 393's email link works with the 392 flag off: `?fill=1` opens the import sheet from today's bar.
- `FEATURE_FILL_FROM_SITE` goes on in Preview first; Production only on the founder's OK.

---

## How We'll Know

- From 390 on, `site_import_*` counts per surface: how many saw it, started, finished, failed (by reason) and skipped.
- After 392 and 393 are live: share of approved claims that import within 7 days.
