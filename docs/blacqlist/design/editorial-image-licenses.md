# Editorial image licenses

**Status:** ⚠️ **Recorded, with one open confirmation.** **Twenty-three of thirty**
photographs are cleared outright — the original twelve, the six added on 2026-08-09
in PR #23, the two bento fills, `suit-and-ledger`, and the **three city skylines
added on 2026-09-03**. **Seven** frames added the same day carry an inferred
clearance that needs one word from the founder — see
[The 2026-09-03 additions](#the-2026-09-03-additions). **Nine more** were added on
2026-10-07 and are cleared by name, Canva Pro — see
[The 2026-10-07 additions](#the-2026-10-07-additions). **Five more** were added on
2026-10-15 as guide and collection covers and are cleared by name, Canva Pro, plus
one 2026-10-07 frame put to use — see
[The 2026-10-15 additions](#the-2026-10-15-additions).
**Last updated:** 2026-12-23 (guide placements for 477; no new files)

`.claude/rules/3d-assets.md` requires a recorded license per asset before it enters
the product: source, author, license name, and commercial-use confirmation.

**Source of record:** all twenty-three cleared photographs were obtained through the
founder's **Canva Pro** subscription and are licensed under the **Canva Content
License Agreement (Pro content)** `[Decision — founder statement, 2026-08-09]`. The
statement was made twice: once about the original twelve, and again about the
staging-directory frames once they were selected — *"they still came from canva.
All of them."* The two later additions come out of the same staging directory and
are covered by the same statement. The three 2026-09-03 skylines were cleared by
name on the same footing — *"the license is the same as the other city images"*
`[Decision — founder, 2026-09-03]`.

**Two files in this record are not stock at all.** `public/brand/node-bg.webp` and
`public/icons/q-frame.webp` are **first-party BLACQList brand artwork** — the node
network and the Q monogram frame — and sit on the same footing as the five SVGs in
`public/brand/`. They are listed at the end for completeness because they entered
the product in the same commit, not because they need a stock license.

That license permits commercial use without attribution, and it carries three
restrictions that bind how these files may be used here. They are written out in
[Canva Pro restrictions that bind us](#canva-pro-restrictions-that-bind-us) below —
read that section before placing any of these images on a new surface.

---

## The pool

**Twenty photographs**, from three selections.

**The original twelve** arrived as 3840×2560 JPEGs (~5.7 MB each) in
`public/images/listings/`. They matched no live listing and were referenced by no
file `[Measured — repo grep, 2026-08-09]`. Under
[Decision 023](../../ops/decision-log.md), business cards get the generated F-1
abstract tile rather than stock photography, so this pool was repointed from a
dead listing-cover set to **page and editorial imagery**, which is the use
`photographic-style-direction.md` actually asks for.

They were optimized to 1600px-wide WebP in `public/images/editorial/` and the
68 MB of originals were deleted in the same commit. `public/images` went from
69 MB to 1.5 MB `[Measured — du, 2026-08-09]`.

**The six added in PR #23** did not come from `public/images/listings/`. They were
selected out of two staging directories the founder assembled separately —
`public/images/city-images/` (7 PNGs) and `public/images/BL-image-sourcing/`
(26 PNGs) — and are the same Canva Pro provenance as the twelve
`[Decision — founder statement, 2026-08-09]`.

**The two added after them** — `physician-portrait.webp` and `agency-desk.webp` —
came out of the same `BL-image-sourcing/` staging set, on the founder's later
instruction to fill the two photo-less bento tiles
`[Decision — founder, 2026-08-09: "I also want the two images back in the bento
area"]`. **`suit-and-ledger.webp` followed on 2026-08-10** from the same set, on
the founder's instruction to give `professional-services` its own frame
`[Decision — founder, 2026-08-10]`. Roughly seventeen frames in those directories
remain unselected and available; they are archived outside the repo (see below),
not deleted.

Re-run with `pnpm images:editorial` if the pool changes.

**Committed weight: 2.5 MB** `[Measured — du, 2026-08-10]` — `editorial/` 1.6 MB,
`cities/` 428 KB, `hero-bg.jpg` 450 KB. The six PR #23 frames cost ~830 KB; the
three bento-fill frames add 216 KB.

---

## The staging archive

The 33 unoptimized source PNGs — `BL-image-sourcing/` (26 frames, 123 MB) and
`city-images/` (7 frames, 36 MB) — **were moved out of the repo on 2026-08-09**
`[Decision — founder, 2026-08-09]` to `../blacqlist-image-archive/`, a sibling
folder outside version control.

They had been sitting inside `public/`, which meant that even though PR #23
git-ignored them, they still uploaded into every Vercel build context and partly
undid PR #20's 68 MB → 1.5 MB reduction. **`public/images` went 161 MB → 2.3 MB
on the move** `[Measured — du, 2026-08-09]`, and nothing that ships changed —
typecheck, lint, build, and the full test suite were re-run after the move to
prove it.

**Moved, not deleted — and the archive immediately earned its keep.** The two
remaining photo-less bento tiles, `healthcare` and `social-media-marketing`, were
filled later the same day from `BL-image-sourcing/health_professional2.png` and
`professional2.png`, both pulled straight out of the archive; `professional4.png`
followed the next day for `professional-services`. Roughly seventeen
unselected frames are still there. The `.gitignore` entries stay in place as a
standing guard in case a copy is dropped back into `public/` for another selection
pass.

---

## Inventory

All thirty share one provenance, so the license columns are uniform. They are
written per row anyway rather than collapsed into a note — `3d-assets.md` asks for
a record **per asset**, and a table that stays row-complete survives the pool being
split or added to later. That is exactly what happened, three times over: the six
PR #23 rows, the two bento rows, and now the ten 2026-09-03 rows all slotted in
without reshaping the table.

⚠ **Seven rows carry a footnote, not a clearance.** The Discover-bin frames are
marked `Canva Pro [Assumption]` because the founder's clearance statement named the
*city images*. Read
[The 2026-09-03 additions](#the-2026-09-03-additions) before shipping them.

| File | Size | Where used | Source | Author / rights holder | License | Commercial use | Attribution required |
|---|---|---|---|---|---|---|---|
| `afrofuturist-bookshop.webp` | 110 KB | `/about` hero (bento tile moved to `notebook-skyline`, 2026-10-07) | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `sable-fitness-collective.webp` | 95 KB | `/about` pull band + category bento — `wellness-health` (moved to `quiet-moment` and back the same day, founder 2026-10-07) | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `asha-osei-photography.webp` | 104 KB | homepage triptych — 01 Discover | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `calabash-candles.webp` | 53 KB | category bento — `retail-gifts` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `crown-and-coil-studio.webp` | 83 KB | `/for-business` closing band (bento tile moved to `braiding-chair`, 2026-10-07) | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `diaspora-creative-agency.webp` | 80 KB | homepage triptych — 03 Connect | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `melanin-law-group.webp` | 40 KB | category bento — `legal-financial` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `peach-and-rye-kitchen.webp` | 88 KB | homepage triptych — 02 Support | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `rooted-tech-solutions.webp` | 96 KB | category bento — `technology` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `soleil-kidswear.webp` | 37 KB | category bento — `childcare-family` **only** | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `ujima-construction.webp` | 83 KB | category bento — `construction-trades` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `zinga-interior-design.webp` | 147 KB | category bento — `home-living` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `bbq-plate.webp` | 137 KB | category bento — `food-dining` (feature tile) | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `hands-and-drums.webp` | 140 KB | category bento — `arts-culture` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `leather-and-denim.webp` | 131 KB | category bento — `fashion-apparel` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `cities/atlanta.webp` | 137 KB | city chapters (home) + `/cities` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `cities/houston.webp` | 143 KB | city chapters (home) + `/cities` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `cities/chicago.webp` | 142 KB | city chapters (home) + `/cities` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `physician-portrait.webp` | 74 KB | category bento — `healthcare` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `agency-desk.webp` | 69 KB | category bento — `social-media-marketing` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `suit-and-ledger.webp` | 72 KB | category bento — `professional-services` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `cities/dc.webp` | 127 KB | city chapters (home) + `/cities` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `cities/los-angeles.webp` | 196 KB | city chapters (home) + `/cities` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `cities/new-orleans.webp` | 167 KB | city chapters (home) + `/cities` | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `categories/brick-and-mortar.webp` | 98 KB | **Retired 2026-10-07** — no longer referenced; replaced by `counter-handoff` | Canva Pro `[Assumption]` | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) `[Assumption]` | Yes, with restrictions below | No |
| `categories/restaurants.webp` | 103 KB | `/discover` banner — `?type=restaurant` | Canva Pro `[Assumption]` | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) `[Assumption]` | Yes, with restrictions below | No |
| `categories/products-and-services.webp` | 136 KB | `/discover` banner — `?type=service_provider` **and** `?type=vendor` | Canva Pro `[Assumption]` | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) `[Assumption]` | Yes, with restrictions below | No |
| `categories/professionals.webp` | 59 KB | `/discover` banner — `?type=professional` | Canva Pro `[Assumption]` | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) `[Assumption]` | Yes, with restrictions below | No |
| `categories/creatives.webp` | 64 KB | `/discover` banner — `?type=creative` | Canva Pro `[Assumption]` | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) `[Assumption]` | Yes, with restrictions below | No |
| `categories/events.webp` | 78 KB | `/discover` banner — `?type=event` | Canva Pro `[Assumption]` | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) `[Assumption]` | Yes, with restrictions below | No |
| `categories/jobs.webp` | 42 KB | `/discover` banner — `?type=job` | Canva Pro `[Assumption]` | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) `[Assumption]` | Yes, with restrictions below | No |
| `counter-handoff.webp` | 209 KB | `/discover` banner — `?type=business` + homepage Brick & Mortar avenue tile | | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `citrus-harvest.webp` | 315 KB | `/for-business` hero (since 2026-10-07; too tall a subject for the 4:1 `/discover` band, fits the 4:3 hero) | | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `cafe-planning.webp` | 125 KB | story cover — *The list we could not find* (DB value, see below) | | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `braiding-chair.webp` | 119 KB | category bento — `beauty-grooming` | | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `quiet-moment.webp` | 53 KB | Not used (founder put the exercising women back on `wellness-health`) | | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `notebook-skyline.webp` | 77 KB | category bento — `books-publishing` | | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `notebook-and-laptop.webp` | 114 KB | Not used (was planned for the *The list we could not find* cover) | | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `desk-paperwork.webp` | 83 KB | story cover — *A page, not a listing* (DB value, see below) | | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |
| `farmer-and-cattle.webp` | 256 KB | `/discover` default banner (no type) | | Canva Pro | Canva contributor — `[Unknown]`, see note | Canva Content License (Pro) | Yes, with restrictions below | No |

Rows 13–18 are the PR #23 additions, rows 19–21 the bento fill and
`professional-services`, and the last ten the 2026-09-03 additions. Only the
`cities/` and `categories/` files live outside `public/images/editorial/` itself;
the path column says so where it applies. Sizes `[Measured — ls, 2026-08-09]`,
except `suit-and-ledger` `[Measured — ls, 2026-08-10]` and the last ten
`[Measured — ls, 2026-09-03]`.

**Two first-party brand assets** entered the product in the same commit and are
recorded here so nothing in `public/` is unaccounted for. They are **not** stock and
need no third-party license:

| File | Size | Where used | Source | Rights holder | License |
|---|---|---|---|---|---|
| `public/brand/node-bg.webp` | 11 KB | `ImageFallback` — the F-1 node ground on every photo-less card and hero | Founder-supplied brand artwork | The BLACQList | First-party — same footing as `public/brand/*.svg` |
| `public/icons/q-frame.webp` | 17 KB | `ImageFallback` — the ring the monogram sits inside | Founder-supplied brand artwork | The BLACQList | First-party — same footing as `public/brand/*.svg` |

These two replace CSS stand-ins (five seeded `radial-gradient` dots and a
`border-2` circle with a rotated `<span>` for the Q tail)
`[Decision — founder, 2026-09-03]`. Restriction 3 below — *no use as a trademark or
logo* — does not reach them; the Q frame **is** the brand mark, which is exactly why
it could not have been a licensed stock file.

**All three bento-fill frames depict people** — a physician in a white coat, a
person working at a desk in an agency office, and a man in a suit reviewing
documents. Unlike the six PR #23 frames, which were deliberately people-free,
restriction 2 bites on these three. See
[Restriction 2 and the bento portraits](#restriction-2-and-the-bento-portraits).

**On the `[Unknown]` author.** Canva does not surface the individual contributor's
name on a Pro stock download, and the filenames here were assigned by us, not by
Canva — so the photographer is not recoverable from the files we hold. The
**licensor** is Canva, which is the party whose terms govern our use, and
attribution is not required, so nothing turns on the gap. It is marked `[Unknown]`
rather than left blank because that is the honest state, per
`.claude/rules/no-fabrication.md`.

**Confirmed: these are Canva stock, not Magic Media**
`[Decision — founder statement, 2026-08-09]`. The rows above stand as written, and
the consequence is that **restriction 2 below — no implied endorsement by
identifiable people — is in force**. It would have fallen away for AI-generated
content, where there is no model to release. It does not fall away here.

**"Unplaced — pool"** means the file is committed and optimized but rendered
nowhere. It is available for guides and BLACQLight once editorial content exists
— both tables are at **0 rows** `[Measured — psql prod, 2026-08-09]`.

---

## The six new frames — PR #23

**Status: ✅ resolved.** `[Decision — founder statement, 2026-08-09]` — *"they still
came from canva. All of them."* The six inherit the whole record above, including
all three restrictions. They are in the inventory table; this section stays for the
source-frame mapping and the rejection note below, which live nowhere else.

Six photographs were selected on 2026-08-09 — three city skylines and three
category frames — from two staging directories the founder assembled outside the
original pool: `public/images/city-images/` and `public/images/BL-image-sourcing/`.

| File | Size | Source frame | Where used |
|---|---|---|---|
| `cities/atlanta.webp` | 137 KB | `city-images/atl1.png` | City chapters (home) + `/cities` |
| `cities/houston.webp` | 143 KB | `city-images/hou2.png` | City chapters (home) + `/cities` |
| `cities/chicago.webp` | 142 KB | `city-images/chi1.png` | City chapters (home) + `/cities` |
| `editorial/bbq-plate.webp` | 137 KB | `BL-image-sourcing/food3.png` | Category bento — `food-dining` (feature tile) |
| `editorial/leather-and-denim.webp` | 131 KB | `BL-image-sourcing/fashion4.png` | Category bento — `fashion-apparel` |
| `editorial/hands-and-drums.webp` | 140 KB | `BL-image-sourcing/culture3.png` | Category bento — `arts-culture` |

Sizes are `[Measured — ls, 2026-08-09]`; every file is under the 150 KB budget
ticket 113 sets. The source PNGs are no longer in the repo — see
[The staging archive](#the-staging-archive).

**Restriction 2 has real teeth on this set.** All three category frames were chosen
to be **people-free** — a plate of food, a flat-lay of boots and denim, hands on
drums with no faces — so the identifiable-person restriction, which is now
confirmed to bind them, cannot actually bite. The three skylines contain no
identifiable people either. That is not luck: people-free frames are also the ones that survive a short
wide tile without decapitating anybody, so the crop constraint and the license
constraint select for the same photographs.

### Rejected: `chi2.png` — Cloud Gate

`city-images/chi2.png` is a photograph of **Cloud Gate** ("The Bean"), the sculpture
by **Anish Kapoor** in Millennium Park. It was the strongest Chicago frame on
composition and was **rejected on rights, not taste**.

Cloud Gate is a copyrighted sculpture, and its commercial photography rights have
been actively asserted — the artist has pursued commercial users of the work's
image. US architectural freedom-of-panorama does **not** extend to sculpture, so a
photograph of it used to promote a commercial platform is a different question from
a photograph of a skyline. `chi1.png` — an aerial of the Gold Coast and the
lakefront — carries no such encumbrance and was chosen instead.

Recorded here so nobody swaps it back in on the grounds that it is the better
picture. It is the better picture. `[Needs professional review]` if it is ever
genuinely wanted.

---

## The two bento frames — `healthcare` and `social-media-marketing`

**Status: ✅ recorded.** Same Canva Pro provenance, same license, same three
restrictions `[Decision — founder statement, 2026-08-09]`.

These two tiles had been left on the `PHOTO_ABSENT` designed ground on the
`CATEGORY_PHOTOS` guard's own logic — *an unmatched photo is worse than an honest
designed tile*. The founder reversed that for these two specifically
`[Decision — founder, 2026-08-09: "I also want the two images back in the bento
area"]`, and the archive had matching frames, so the guard's condition was met
rather than overridden.

| File | Size | Source frame | Where used |
|---|---|---|---|
| `editorial/physician-portrait.webp` | 74 KB | `BL-image-sourcing/health_professional2.png` | Category bento — `healthcare` |
| `editorial/agency-desk.webp` | 69 KB | `BL-image-sourcing/professional2.png` | Category bento — `social-media-marketing` |

Sizes `[Measured — ls, 2026-08-09]`; both are well under the 150 KB budget ticket
113 sets. `agency-desk.webp` carries a `PHOTO_FOCAL` entry of `object-[50%_30%]`
to keep the subject's head inside the bento crop; `physician-portrait.webp` needs
none at the default.

With these two the category bento reached **9 of 9 photographic**, so
`PHOTO_ABSENT` renders nowhere on that grid today. It stays in `surfaces.ts`
because a new category, or a category whose frame is ever withdrawn, falls back to
it, and a fallback that only exists once it is needed is a fallback that does not
work.

Note what that sentence implies: the bento renders the **top nine categories by
live listing count**, so a frame added for a category outside the top nine is
mapped but not yet rendered. That is correct behaviour — the map is keyed on the
category slug, not on a grid position, and it starts working the day the category
ranks. `suit-and-ledger` is in exactly that position; see the section below.

---

## The `professional-services` frame — `suit-and-ledger`

**Status: ✅ recorded.** Same Canva Pro provenance, same license, same three
restrictions `[Decision — founder statement, 2026-08-09]`, added on the founder's
instruction `[Decision — founder, 2026-08-10: "add the image for Professional
Services in the bento area"]`.

| File | Size | Source frame | Where used |
|---|---|---|---|
| `editorial/suit-and-ledger.webp` | 72 KB | `BL-image-sourcing/professional4.png` | Category bento — `professional-services` |

Size `[Measured — ls, 2026-08-10]`; 1600×1067, WebP q82, well under the 150 KB
budget ticket 113 sets.

**It does not render yet, and that is expected.** The bento takes the top nine
categories by published-listing count, and `professional-services` currently sits
tenth `[Observed — local dev render, 2026-08-10]`:

| Rank | Category | Published listings |
|---|---|---|
| 1 | `food-dining` | 84 |
| 2 | `beauty-grooming` | 25 |
| 3 | `wellness-health` | 21 |
| 4 | `legal-financial` | 16 |
| 5 | `fashion-apparel` | 15 |
| 6 | `healthcare` | 11 |
| 7 | `arts-culture` | 11 |
| 8 | `social-media-marketing` | 10 |
| 9 | `retail-gifts` | 9 |
| **10** | **`professional-services`** | **7** |

Two listings short. The frame is mapped, committed, and inert until the category
ranks — at which point it appears with no further change. The category's only
current appearance on the homepage is the hero chip labelled "Professionals",
which carries no photograph.

Counts are from the local dev render against the configured Supabase project;
production counts may differ, and the rank is what matters, not the absolute
numbers.

**Why this frame and not the other four.** The archive holds five `professional*`
frames, all 1920×1280. Four were rejected because they read as a *specific*
profession rather than the catch-all this category has to cover:

| Frame | What it shows | Verdict |
|---|---|---|
| `professional1.png` | A dentist and a patient, blue gloves, hand mirror | Reads healthcare — already held by `physician-portrait` |
| `professional2.png` | Navy suit against a wall of bound volumes | **Already used** as `agency-desk` |
| `professional3.png` | Pinstripe suit beside a FOR SALE sign | Reads real estate, not the catch-all |
| `professional4.png` | Tan suit at a glass desk, pen over a bound document stack | **Selected** |
| `professional5.png` | The same shoot as 4, one step wider | Passed over — see below |

4 and 5 are the same subject in the same office minutes apart. The tighter of the
two was taken on crop grounds: every bento tile is far taller than the source's
3:2, so `object-cover` scales by height and discards **width**, and a subject that
fills more of the frame is the one that survives it.

**Reusing `melanin-law-group.webp` for this slug was never an option.** The
`CATEGORY_PHOTOS` docblock rules it out in its own words — two slugs pointing at
one file duplicates the frame in a single grid the day both categories rank, and
`legal-financial` and `professional-services` are exactly the pair most likely to
rank together.

**It is a bright frame**, which puts it in the `physician-portrait` hazard class —
blown-out windows behind the subject, a glass desk under him, and the caption
band's `text-xs` light-gold count line owes 4.5:1 as small text. It was measured
before it shipped rather than after; the figure is in `PHOTO_PLATE_TINT`'s note in
`lib/design/surfaces.ts`.

Restriction 2 is live on it — see
[Restriction 2 and the bento portraits](#restriction-2-and-the-bento-portraits),
which carries one extra condition specific to this frame.

### Restriction 2 and the bento portraits

`physician-portrait.webp` shows a physician; `agency-desk.webp` shows a person at
a desk; `suit-and-ledger.webp` shows a man in a suit reviewing documents. All
three are identifiable, so **restriction 2 — no implied endorsement by
recognizable individuals — is live on these three in a way it was not on the six
people-free PR #23 frames.**

What that rules out here, concretely:

- None may be placed beside a **named** business, practice, or agency in a way
  that reads as that business's staff, owner, or clinician. This is the same rule
  [Naming caution](#naming-caution) already imposes for brand reasons; the license
  reaches it independently.
- A category tile is a safe placement precisely because it names a **category**,
  not a business — "Healthcare · 11 businesses" makes no claim about who the person
  is. Moving any of these files to a surface that names an entity is a new
  decision, not a reuse.
- None belongs in a sensitive context — the healthcare frame in particular must
  not illustrate anything implying a medical condition, outcome, or claim.
- `suit-and-ledger.webp` carries one extra edge. It reads as an accountant or
  consultant at work, so it must not illustrate anything that would imply the
  person gives **financial, tax, or legal advice on our behalf**, and it must not
  appear next to a pricing, subscription, or money-movement surface where that
  reading is available. A category tile is not that surface.

Anyone adding a second placement for any of the three needs a recorded decision, on
the same footing as `soleil-kidswear.webp` below.

---

## The 2026-09-03 additions

Twelve files arrived in one delivery from the founder, as PNGs dropped straight
into their destination folders: *"these are missing images that are to replace the
placeholders as well as the default card node background as well as an actual frame
to hold the initials instead of the current drawn q frame"*
`[Decision — founder, 2026-09-03]`. Ten are photographs and belong in this record.
Two are brand artwork and are listed here only because they shipped in the same
commit.

### Source-frame mapping

| File | Source PNG | Where used |
|---|---|---|
| `cities/dc.webp` | `images/cities/dc.png` | City chapters (home) + `/cities` |
| `cities/los-angeles.webp` | `images/cities/losAngeles.png` | City chapters (home) + `/cities` |
| `cities/new-orleans.webp` | `images/cities/newOrleans.png` | City chapters (home) + `/cities` |
| `categories/brick-and-mortar.webp` | `categories/brick-and-mortar.png` | `/discover` banner — `?type=business` |
| `categories/restaurants.webp` | `categories/restaurants.png` | `/discover` banner — `?type=restaurant` |
| `categories/products-and-services.webp` | `categories/products-and-services.png` | `/discover` banner — `?type=service_provider` **and** `?type=vendor` |
| `categories/professionals.webp` | `categories/professionals.png` | `/discover` banner — `?type=professional` |
| `categories/creatives.webp` | `categories/creatives.png` | `/discover` banner — `?type=creative` |
| `categories/events.webp` | `categories/events.png` | `/discover` banner — `?type=event` |
| `categories/jobs.webp` | `categories/jobs.png` | `/discover` banner — `?type=job` |
| `public/brand/node-bg.webp` | `brand/node-bg.png` | `ImageFallback` node ground — **first-party, not stock** |
| `public/icons/q-frame.webp` | `icons/q-frame.png` | `ImageFallback` monogram ring — **first-party, not stock** |

All ten photographs were converted at **WebP q74**, 1600×1067 — the house 3:2.
q74 rather than the q82 used through 2026-08-10 because at q82 these particular
frames landed at 175–261 KB against a house band of 137–143 KB
`[Measured — sharp, 2026-09-03]`. `los-angeles.webp` still lands at 196 KB; a
skyline of glass facades is high-frequency everywhere and there is no quality left
to take without visible blocking. It ships anyway because `next/image` re-encodes
at request time — the source weight is repo cost and transform input, not delivered
bytes.

The source PNGs are still untracked in `public/`. They can be deleted once the
WebP set is live, on the same footing as
[The staging archive](#the-staging-archive) — but deleting a founder-supplied file
needs the founder's word, so they stay until then.

### License

**The three city skylines are cleared by name.** *"the license is the same as the
other city images"* `[Decision — founder, 2026-09-03]`, answering a direct question
about `dc.png`, `losAngeles.png` and `newOrleans.png`. That puts them on exactly the
footing of `atlanta` / `chicago` / `houston`: Canva Pro, commercial use allowed,
attribution not required, all three restrictions below live.

⚠ **The seven Discover-bin frames are marked `[Assumption]`, and that is
deliberate.** They arrived in the same delivery, but the clearance statement names
the *city* images. Same-delivery is not the same as same-license, and
`no-fabrication.md` does not allow the inference to be written down as a fact. The
honest reading is that they are almost certainly Canva Pro like everything else in
this record — but "almost certainly" is `[Assumption]`, not `[Decision]`.

**What clears it:** one sentence from the founder confirming the seven category
frames came from Canva Pro too. On that word, change the fourteen `[Assumption]`
marks in the inventory table to the plain form and change this file's status header
back to ✅.

### Restriction 2 — the per-frame audit

Every one of the seven bin frames was opened and read, because restriction 2 turns
on what is *in* the picture, not on where the file came from
`[Observed — visual inspection, 2026-09-03]`:

| Frame | What it shows | Restriction 2 |
|---|---|---|
| `brick-and-mortar` | Bearded shop owner in a brown apron, arms crossed, warm-lit general store | **Live** — one highly identifiable subject |
| `restaurants` | Burger with a fried egg, fries, two pizzas on weathered wood | Not live — people-free |
| `products-and-services` | Handmade soap, twine, star anise, cinnamon, coffee beans on dark wood | Not live — people-free |
| `professionals` | Tight headshot, dark suit and blue tie, blurred law-library shelves | **Live** — one highly identifiable subject |
| `creatives` | Street film shoot — camera operator's hands on a cinema camera, two people behind it | **Live** — identifiable at full frame |
| `events` | Large festival crowd at dusk, flags up, sunset behind | **Live** — many identifiable faces |
| `jobs` | Office meeting, a woman reading a document, colleague in the foreground | **Live** — identifiable subjects |

Five of seven carry identifiable people, which is a much higher rate than the PR #23
set, where people-free frames were selected on crop grounds and happened to clear
the restriction for free. That option was not available here — a bin called
Professionals or Jobs that shows no people would not read as the bin.

**The placement is the safe kind, and it is safe for a structural reason, not a
lucky one.** A Discover banner heads a *bin*. It names a category and never a
business, so no frame can read as any particular business's owner, staff, or
customers — which is precisely the claim restriction 2 forbids. Every frame renders
`alt=""` with the `<h1>` beneath carrying the meaning, so nothing in the picture is
asserted as fact. The same fence the bento portraits sit behind applies here
verbatim: **a second placement for any of these five is a new decision, not a
reuse** — see
[Restriction 2 and the bento portraits](#restriction-2-and-the-bento-portraits).

`events.webp` deserves one extra note. It is the only frame in the whole pool
showing a *crowd* of identifiable people rather than one or two, and a crowd photo
carries the same restriction multiplied. It must not be captioned as a BLACQList
event, a specific festival, or anything that implies those attendees are our users.

### ⚠ `brick-and-mortar.webp` reads as AI-generated

The signage along the left shelf edge is garbled — letterforms that resolve to
nothing at full resolution `[Observed — visual inspection, 2026-09-03]`. That is the
classic generative-image tell, and once seen it is hard to unsee.

This is raised rather than quietly accepted because the frame heads the bin for
*physical storefronts*, on a directory whose entire proposition is that the
businesses are real. Nothing about it breaks the license — Canva sells generative
content under the same Content License, and the restrictions in this file already
cover it. The exposure is credibility, not law.

The mitigation already shipped is the same structural one: it is decorative
(`alt=""`), it heads a category and never a business, and no copy claims the shop is
real. `[Recommendation]` — if a hand-shot storefront frame is available, swap it;
this is the one frame in the set where provenance and product promise rub against
each other. Not a blocker.

### Crop verification — measured, not estimated

Every banner frame was rendered at the crop `object-cover` will actually produce and
inspected, at both the ordinary desktop band (1440×300 → 333 visible source rows of
1067) and the tightest real case (1920×300 → 250 rows)
`[Measured — sharp extract at the configured `PHOTO_FOCAL` value, 2026-09-03]`.

**The seven focal values in `lib/design/surfaces.ts` are correct as set** — no face
is cut in half, no subject is decapitated, and no frame loses its subject at the
tight band.

`professionals.webp` was the one genuinely at risk: a tight vertical portrait in a
~4.8:1 letterbox has very little room, and an arithmetic estimate made before
rendering predicted a decapitated crop. **The estimate was wrong.** At the configured
30% the face sits whole at 1440 with headroom, and at 1920 only the crown clips —
an ordinary editorial portrait crop. 26% was tried as an improvement and is worse:
it buys nothing at the top and cuts the chin at the tight band. 0%, 15% and 45% all
fail. 30% stands.

`creatives.webp` at 40% shows the cinema camera and the operator's hands with the
standing subjects cropped to torsos. That is on-brief for "studio session" and it
also happens to remove the identifiable faces — a lower value (20%, 28%) brings
faces back into frame and is strictly worse on restriction 2. 40% stands.

### The two first-party assets

`node-bg.webp` and `q-frame.webp` are BLACQList brand artwork, not stock. They sit
with the five SVGs in `public/brand/` and need no third-party license. They replaced
CSS stand-ins in `ImageFallback` — five seeded `radial-gradient` dots and a
`border-2` circle with a rotated `<span>` for the Q tail — drawn only because the
real assets did not exist yet.

Restriction 3 — *no use as a trademark or logo* — is the reason this matters rather
than being a footnote. The Q frame **is** the brand mark. It could never have been a
licensed stock file, and no stock file may ever take its place.

Two measurements govern how they are used, both recorded in the component:

- **Ring geometry** `[Measured — sharp alpha channel, 2026-09-03]`: cropped square
  at 320×320 with the ring centred, the ring occupies 80.8% of the box and its hole
  65.8%. That is why the monogram box grew — to 96px (hero) / 64px (card), which
  draw a 77.6px / 51.7px ring against the 80px / 56px CSS rings they replace. The
  card size is set by the tightest host: `CollectionBusinessCard` puts a card
  fallback in a 112×112 tile, so box + `gap-2` + the ~14px label has to fit 112px.
- **Ground luminance** `[Measured — sharp raw pixels, 2026-09-03]`: across all
  1,196,400 pixels the p99 luminance is 0.0081 — 15.5:1 against off-white. The
  artwork is near-black everywhere except the node cores, so it ships undimmed where
  the old CSS field needed `opacity-30`.

---

## The 2026-10-07 additions

The founder added eleven PNGs (`public/images/editorial/84.png`–`94.png`,
2880×1920) and asked for two things: stop repeating photos where a new one fits,
and fix the `/discover` Businesses banner, which looked soft next to the others
`[Decision — founder, 2026-10-07]`.

**License.** All eleven are **Canva Pro**, Content License Pro, no attribution
required — *"Canva Pro"*, answering a direct question about these files
`[Decision — founder, 2026-10-07]`. All three restrictions below apply.

**Why the Businesses banner looked poor.** `categories/brick-and-mortar.webp` was
1600×1067. A 1440×480 banner on a 2x screen needs about 2880 device pixels across,
so the frame was stretched about 1.8×, and it was AI-made (see the ⚠ note above).
The two new banner frames are exported at **2400px wide** (budget 320 KB) instead of
1600, which `next/image` serves at `w=3840` on 2x screens. The optimizer now takes a
width and a KB budget: `pnpm images:editorial <src> <out> 2400 320`.

### Source-frame mapping

| File | Size | Source | Width | Where used | Replaces (the repeat) |
|---|---|---|---|---|---|
| `counter-handoff.webp` | 209 KB | `84.png` | 2400 | `/discover?type=business` banner + Brick & Mortar avenue tile | `categories/brick-and-mortar.webp` |
| `citrus-harvest.webp` | 315 KB | `94.png` | 2400 | `/for-business` hero, see the follow-ups below | `discover-cover.webp` (same AI scene as brick-and-mortar) |
| `cafe-planning.webp` | 125 KB | `90.png` | 1600 | story cover, *The list we could not find* (was the `/for-business` hero) | `peach-and-rye-kitchen` (also homepage triptych 02) |
| `braiding-chair.webp` | 119 KB | `91.png` | 1600 | bento `beauty-grooming` | `crown-and-coil-studio` (also `/for-business` closing band) |
| `quiet-moment.webp` | 53 KB | `87.png` | 1600 | not used, see the follow-up below | `sable-fitness-collective` (also `/about` band) |
| `notebook-skyline.webp` | 77 KB | `88.png` | 1600 | bento `books-publishing` | `afrofuturist-bookshop` (also `/about` hero) |
| `notebook-and-laptop.webp` | 114 KB | `86.png` | 1600 | not used, see the follow-ups below | `hands-and-drums` (also bento `arts-culture`) |
| `desk-paperwork.webp` | 83 KB | `85.png` | 1600 | story cover, *A page, not a listing* | `calabash-candles` (also bento `retail-gifts`) |

Sizes `[Measured — ls, 2026-10-07]`. The two story covers live in
`editorial_articles.cover_image_path`, a DB value, so they change only after the
files are live, through GATE-DATA (staging, then prod).

**Not used:** `89.png` (fabric shop) has a cut-out subject with a visible halo and
is upscaled; `92.png` shows a child, and minors appear only on the
`childcare-family` tile (see [The one frame depicting a minor](#the-one-frame-depicting-a-minor));
`93.png` (cattle farmer) was spare at first and became the default banner the same
day (see the follow-up below).

**Kept as a repeat, on purpose:** `bbq-plate` (food tile and the *spending on
purpose* cover), because none of the new frames is food; the banner and avenue-tile
pairs, because each tile shows the photo its click lands on; and the shared
`service_provider` / `vendor` banner.

**Retired:** `categories/brick-and-mortar.webp` and `discover-cover.webp` are no
longer referenced. They stay in the repo until the founder OKs deleting them.

**Same-day follow-up (founder, 2026-10-07).**

- The `/discover` default banner moved from `citrus-harvest` to `farmer-and-cattle`
  (`93.png`, 2400px, 256 KB). The banner is 480px tall at every desktop width, so at
  1914px it is a 4:1 strip showing about 37% of the frame's height. The grower's head
  and face take up nearly half his frame, so no crop kept him whole. A half-width
  layout with a side fade fixed the crop, but the founder wants the photo edge to
  edge. The farmer's hat, face and smile fit a 4:1 strip.
- The `wellness-health` tile went back to `sable-fitness-collective` (the exercising
  women), so it repeats the `/about` band again, by the founder's choice.
- `citrus-harvest` and `quiet-moment` are no longer used. They stay in the repo until
  the founder OKs deleting them.

**Second follow-up (founder, 2026-10-07).**

- `cafe-planning` (the woman writing at a café table) becomes the cover of *The list
  we could not find*, in place of the planned `notebook-and-laptop`. That is still a
  DB value, so it changes through GATE-DATA. The file is already live.
- The `/for-business` hero takes `citrus-harvest`, an owner at work. Its 4:3 box
  shows the grower whole, which the 4:1 `/discover` strip could not.
- `notebook-and-laptop` is no longer planned for anything. It stays in the repo for
  later use, such as a blog.

### Restriction 2

Every new frame shows identifiable adults: a counter hand-off between two women, a
grower picking oranges, a farmer feeding cattle, a woman writing at a café table, a stylist braiding a
client's hair, a woman with eyes closed, a young person with a notebook against a skyline, a
woman with a notebook and laptop, a man at a desk with paperwork
`[Observed — visual inspection, 2026-10-07]`. Each is placed with `alt=""` or a
plain description (the `/for-business` hero), heads a category, banner or story,
and never sits beside a named business, so restriction 2 holds.

## The 2026-10-15 additions

The founder asked for covers on the two owner guides and the four collections
`[Decision — founder, 2026-10-15]`. One cover is the fabric-shop frame from the
2026-10-07 drop (`89.png`), picked by the founder by description: *"the woman in
the textiles store with the green apron"*. The other five are new PNGs
(`96.png`–`100.png`, 1920×1280) dropped for this request.

**License.** `89.png` is Canva Pro, cleared on 2026-10-07. `96.png`–`100.png` are
Canva Pro too `[Decision — founder, 2026-10-15: "they are"]`. All three restrictions
below apply.

### Source-frame mapping

All six are 1920×1280 WebP, made with `pnpm images:editorial <src> <out> 1920 320`
`[Measured — sharp metadata and ls, 2026-10-15]`. Cards are 3:2 like the frames.
The guide page crops to 16:9, and the collection hero is a wide strip that keeps
about 44% of the frame's height on desktop, so each frame with a person has a
`PHOTO_FOCAL` entry.

| File | Source | Size | Shows | Used as |
|---|---|---|---|---|
| `textile-shop.webp` | `89.png` | 235 KB | Woman in a green apron in a fabric shop | Cover of the guide *Start Here: Your First Week as an Owner* |
| `gold-star.webp` | `96.png` | 16 KB | A gold star on a peach ground, no people | Cover of the guide *Reviews That Do Real Work* |
| `chicken-and-waffles.webp` | `97.png` | 164 KB | Fried chicken on a waffle, no people | Cover of the collection *Atlanta Soul Food & Southern Icons* |
| `greenhouse-grower.webp` | `98.png` | 302 KB | A grower with a tablet in a greenhouse | Cover of the collection *Black Farmers You Should Know About* |
| `gallery-visit.webp` | `99.png` | 287 KB | A woman smiling in an art gallery | Cover of the collection *Black Art, Museums and Stages* |
| `beignets-and-coffee.webp` | `100.png` | 132 KB | Beignets and café au lait, no people | Cover of the collection *New Orleans: Creole, Soul and Beyond* |
| `screen-review-form.webp` | 29 KB | reviews guide: the review form, wide (ticket 477) | Our own product, captured 2026-12-23 on staging sample data | The BLACQList | Owned | Yes | No |
| `screen-review-form-phone.webp` | 48 KB | reviews guide: the review form, phone (ticket 477) | Our own product, captured 2026-12-23 on staging sample data | The BLACQList | Owned | Yes | No |
| `screen-owner-reply.webp` | 37 KB | reviews guide: an owner reply under a review, wide (ticket 477) | Our own product, captured 2026-12-23 on staging sample data | The BLACQList | Owned | Yes | No |
| `screen-owner-reply-phone.webp` | 56 KB | reviews guide: an owner reply under a review, phone (ticket 477) | Our own product, captured 2026-12-23 on staging sample data | The BLACQList | Owned | Yes | No |
| `screen-discover-search.webp` | 12 KB | reviews guide: the Discover search bar (ticket 477) | Our own product, captured 2026-12-23 on staging sample data | The BLACQList | Owned | Yes | No |

The covers are DB values (`guides.cover_image_path`,
`collections.cover_image_path`), so they change through GATE-DATA. All six were
empty before, so the rollback is setting them back to null.

**`89.png` was marked "Not used" on 2026-10-07** for a cut-out subject with a
visible halo. The founder chose it anyway. The halo shows at full size around her
hair and shoulders. It is far less visible on a card.

### Restriction 2

Three frames show identifiable adults: the woman in the fabric shop, the grower,
and the woman in the gallery `[Observed — visual inspection, 2026-10-15]`. Each sits
with `alt=""` at the top of a guide or collection, never beside one named business.
The collection pages do list named businesses further down, but under their own
photos and below the hero, so the hero does not read as any one business's owner or
staff. Restriction 2 holds. The grower in particular must not move onto a farm's
listing.

---

## The 2026-12-23 guide placements

Ticket 477 (guide layout D) puts five frames that are **already in this record** into the reviews guide, `/guides/reviews-that-do-real-work`. There are no new files and no new license. All five are Canva Pro, cleared earlier, and all three restrictions below apply.

| File | Cleared | Slot in the guide | Caption |
|---|---|---|---|
| `notebook-and-laptop.webp` | 2026-10-07 | Cover (founder pick, 2026-12-23) | none |
| `braiding-chair.webp` | 2026-10-07 | Photo break | general |
| `zinga-interior-design.webp` | 2026-08-09 | Photo break | general |
| `leather-and-denim.webp` | 2026-08-09 | Photo break | general |
| `afrofuturist-bookshop.webp` | 2026-08-09 | Under the list of five kinds of business | none |

**Restriction 2.** The guide names no business. The "five businesses" are kinds of place ("the restaurant where they already know your order"), not listings. Captions stay general, so no person in a frame reads as a business's owner, staff or customer `[Observed — board v3.1, 2026-12-23]`.

**Product screenshots.** The guide also shows crops of the review form, an owner reply and the Discover search bar. These are first-party screenshots of staging sample data, captioned "Sample page, made-up data." No license is needed.

**nappy.co.** The founder cleared free Black-focused stock from nappy.co for guides `[Decision — founder, 2026-12-23]`, but D uses none. Before any nappy.co photo enters the product, it needs its own row here with the photo URL, the photographer, the license as read on that date, and the date downloaded.

---

## Canva Pro restrictions that bind us

The Canva Content License is permissive on the two things we needed — **commercial
use is allowed and attribution is not required** — and restrictive on three things
that are live concerns for a business directory. These are conditions of the
license, not style preferences.

| # | Restriction | What it rules out here | Status |
|---|---|---|---|
| 1 | **No standalone redistribution.** The licensed file may be used *within* a design or product; it may not be offered as the file itself, resold, or made available for others to download as stock. | We may render these on pages. We may **not** ever hand one to a business owner as a cover image, seed one into `listings.cover_image_path`, or expose the pool through an "pick an image" picker in the owner dashboard. | ✅ Held — the owner-upload flywheel (Track 4) ships owners an *upload* path, never a library. |
| 2 | **No implied endorsement by identifiable people.** Content depicting recognizable individuals may not be used to suggest that person endorses a product, business, or viewpoint, and may not be used in a sensitive context. | We may **not** place a photo containing a person beside a named business in a way that reads as *that business's* staff, owner, or customers. | ✅ Held — and this is the second, independent reason for the rule already stated under [Naming caution](#naming-caution). The brand reason and the license reason land in the same place. The three frames where this restriction actually bites are the bento portraits — see [Restriction 2 and the bento portraits](#restriction-2-and-the-bento-portraits). |
| 3 | **No use as a trademark or logo.** Licensed content may not be registered or used as a brand mark. | We may **not** build one of these into the BLACQList wordmark, favicon, app icon, or default site-wide OG image — a default OG image is close enough to a brand mark to stay clear of. Per-page editorial OG images are fine. | ✅ Held — brand marks are the five SVGs in `public/brand/`, all first-party. |

### The one frame depicting a minor

`soleil-kidswear.webp` shows a laughing child against a flat studio backdrop. It is licensed on the same terms as the other eleven, but it carries an extra placement rule that is ours, not Canva's.

[Decision — 2026-08-09] It appears on **`childcare-family` in the category bento and nowhere else on the site.** Not the triptych, not a hero, not an OG image, not a collection, not a marketing asset.

The reasoning: a child's likeness in a general brand slot invites the reading that the platform markets to or about children, which is a different product and a different regulatory posture (`data-privacy.md` flags anything touching under-18 users for COPPA). Confined to the one category the frame is literally about, it is descriptive rather than representative. Restriction 2 applies here with the same force as on the adult frames — it must never sit beside a named childcare business as that business's children.

Anyone adding a placement for this file needs a new decision, not a judgement call.

**Two standing conditions on the license itself:**

- **It is tied to the Canva Pro subscription.** Canva's terms treat content already
  used in completed work differently from new downloads, but the safe operating
  assumption is that **if Pro lapses, no new Pro content gets pulled into the
  product**. Existing placements are the founder's call to re-verify at that point.
  `[Assumption — not verified against the current agreement]`
- **Verify before a materially new use.** Canva revises the Content License
  Agreement periodically. This record reflects it as understood on **2026-08-09**;
  before using these images in a materially different way — print, paid media, a
  packaged download, anything commercial beyond web page decoration — re-read the
  current agreement at `canva.com/policies/content-license-agreement`.
  `[Needs professional review]` if the answer is not obvious from the text.

---

## Naming caution

Every filename reads as a business name (`melanin-law-group`,
`peach-and-rye-kitchen`). **None of these correspond to a real listing in the
directory** `[Measured — psql prod, 2026-08-09]`. They are generic editorial
photographs that were named aspirationally when the listing-cover strategy was
still live.

Two consequences that hold regardless of what the license record says:

1. **Never render one of these next to a named business.** A photo captioned or
   positioned as *that* storefront misrepresents the business — the exact failure
   `living-commerce-index.md:63` rules out and the reason business cards use the
   F-1 tile instead. Restriction 2 above reaches the same rule from the license
   side, so this holds on two independent grounds.
2. **These filenames must not leak into user-visible text** — no alt text, no
   caption, no `title` attribute derived from the filename. Every editorial frame
   is placed with `alt=""` — `PhotoPanelGround` defaults to it — because the
   adjacent heading supplies the context and the photo is editorial, not
   documentary (`photographic-style-direction.md` §3). The city skylines are the
   one exception and pass an explicit `alt`, because there the photograph is
   informative and its subject is a real named place.

---

## Placement decisions

Two deviations from the approved plan's Track 3, both deliberate:

| Surface | Plan said | What shipped | Why |
|---|---|---|---|
| `/for-business` | Place a photo | **No photo** (superseded: the hero later took `peach-and-rye-kitchen`, on 2026-10-07 `cafe-planning`, then `citrus-harvest`) | `photographic-style-direction.md` Priority 6 specifies a *"Product screenshot or mockup"* for this slot, not a licensed photograph. Substituting stock there would violate the doc's own spec for the surface. Left for a real product shot. |
| `/collections` | Place a photo | **Image slot wired, no value written** | Priority 4 is *"1 photo per collection"* — that lives in `collections.cover_image_path`, a production DB write and therefore **GATE-DATA**. `CollectionCard` now renders a 3:2 `CoverImage` that reads the column and falls back to the F-1 tile; the founder fills the column through `/admin/collections`, where the form field already exists. |

Homepage hero (Priority 1) was already done before this work —
`public/images/hero-bg.jpg`, wired in `components/home/HomeHero.tsx`.

---

## Aspect ratio

The optimizer preserves the native **3:2** rather than cropping to the plan's
literal 16:9. All twelve original sources are 3:2, which is already the house ratio:
`photographic-style-direction.md` specifies *"Photo-first cards at 3:2 ratio"*,
and the shipped `hero-bg.jpg` is 3:2 at 1920×1280. Slots needing another shape
crop with CSS `object-cover` at render time, so one file serves a wide hero and a
square card without baking a crop decision into the asset.

---

## Delivered bytes

`next/image` re-encodes to WebP/AVIF at serve time regardless of source format,
so this optimization buys **repo weight and build input size, not delivered
bytes**. The user-facing win is that 68 MB no longer sits in the repo and in
every clone, CI checkout, and Vercel build context.
