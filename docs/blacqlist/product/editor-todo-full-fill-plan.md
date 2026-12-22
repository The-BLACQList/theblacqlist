# The BLACQList: Editor To Do First and Full-Fill Import

**Status:** Planned, not built. Written 2026-12-18.
**Source:** `main` at 30e1953f, read-only.
**Goal:**
- An owner opens the editor and sees exactly what's left.
- One website import takes a typical small-business page close to 100%.
- Anything the owner's plan can't show is kept and offered back after an upgrade.

**Follows:** the website import work, Direction B (`site-import-direction-b-plan.md`, tickets 390–394).

---

## Where We Start

- **The founder, 2026-12-18**, after walking the Fill card preview:
  - "I do not like that business owners have to scroll and click tabs to see all the information they should fill out. It feels too hidden and easy to miss."
  - "Import should also fill in as much info as it can find including hours, services, etc. It should bring the user as close to 100% as possible, while still indicating/upselling what can't be shown due to plan limitations."
- **The editor today:**
  - Seven tabs (Basics, Contact & Buttons, Photos & Video, Services, Where to Find Us, Social & Links, More) in a strip that scrolls sideways (`components/listings/finish/EditTabs.tsx:58`). Nothing shows that more tabs exist.
  - Only the strength meter's "Still to Add" chips jump between tabs.
- **The import today** (`lib/import/read-site.ts`, `lib/import/siteImportCore.ts`):
  - It reads only the URL the owner pastes and copies only tagged data.
  - It fills About, phone, email, address, tagged hours, socials and photos.
  - It never fills services, tagline, price range, founded year, search title and description, main button or FAQs. The site's logo lands in the gallery.
- **Plan limits** (`lib/stripe/features.ts`):
  - Free shows 3 photos, no FAQs, no video, a 300-character About, and no socials on business pages.
  - The import greys out and drops anything over the limit.

## Founder Picks (2026-12-18)

| Question | Pick |
|---|---|
| Editor layout | **Section Tiles** (changed 18 Dec, sections workshop pick B; was To Do First): the edit page opens on 7 tiles with status and a peek, one section at a time |
| How hard the import works | **Read more pages + AI fill** |
| Finds over the plan's limits | **Save for after upgrade** |
| AI drafts on Free | **Yes, on all plans** (writing help in the editor stays paid) |

## Tickets

| # | What | Flag |
|---|---|---|
| 395 | Editor Section Tiles: overview tiles with status and peek, one section at a time, Next Up | `FEATURE_EDIT_SECTION_TILES` |
| 396 | Import reads the home page plus up to 4 same-host pages | `FEATURE_IMPORT_FULL_FILL` |
| 397 | AI fill pass (Haiku): services, text hours, tagline, founded, price range, FAQs, search text; main button from booking/order hosts | `FEATURE_IMPORT_FULL_FILL` |
| 398 | Review rows and saves for the new fields, logo as logo, "Takes Your Page from 40% to 92%" | `FEATURE_IMPORT_FULL_FILL` |
| 399 | Kept for After Upgrade: `import_held` table, "7 Photos Waiting · Upgrade to Starter", one-tap add | `FEATURE_IMPORT_FULL_FILL` + migration |

Details are in each ticket file.

## Order

1. This docs PR.
2. The import chain 396 → 397 → 398 → 399. Ticket 395 runs alongside, since it touches different files.
3. A Preview walk at 390px and 1280px on the staging test page.
4. Prod flag flips only on the founder's OK.

## Measures

- `site_import_succeeded` with saved field kinds (398).
- The meter percent before and after an import, on 3 real small-business sites in the staging run.
- Owners who come back to Add What We Kept after an upgrade (399).
