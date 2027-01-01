# 508: Black Institution Label

**Founder, December 31, 2026:** "yes", to a "Black Institution" label for historically Black colleges, Black museums, nonprofits and credit unions.

## Why
Every Page is either Black-Owned or Ally. Nobody privately owns Howard University, a city museum or a member-owned credit union, so neither label is true. "Ally" would be wrong and "Black-Owned" would be a claim we can't prove.

## Change
- **A third label, Black Institution.** The Page and its card show it, with one line saying what it means. The map shows the label.
- **Only our team gives it.** It is not a choice when someone adds a Page, and the database refuses it from an owner's account. A job posted by an institution copies the label.
- **A new category, Colleges & Universities**, under Education & Tutoring.
- **About** and **Terms §4** each gain one paragraph. The existing paragraphs are unchanged.
- **Landmark cards** still list only Black-Owned businesses under "Black-Owned Nearby".
- **`scripts/seeding/relabel.ts`** gives the label to a named list of Pages and can put the old label back. It leaves alone any Page with an owner, a claim or an owner's edit.

## What Stays
- No Page changes when this merges. A Page changes only when it is given the label.
- Black-Owned still goes unsaid, and Ally looks the same.
- Banks with shareholders stay Black-Owned, and so do privately owned galleries.
- A creator is a person and never gets this label.

## Founder Decisions
**January 1, 2027:** "yes, approve the label". That covers the three points below, the production migration, the merge, and the 18 live museum Pages named in PR #762. The other Pages on the second list still need their own OK.

1. **The one line:** "Not privately owned. Black-led, or dedicated to Black communities, history or culture."
2. **The Terms and About paragraphs.** Terms §15 promises registered users notice of material changes. Recommendation: this one is not material, because it adds a label we give and changes nobody's rights or duties. The founder decides.
3. **Which live Pages change.** Each one is named and shown first.

## Release
1. **Done January 1, 2027, and checked.** Run migration `20270124000000_black_institution_label.sql` on production (GATE-DATA). It is safe before the code: it only allows a new value and adds a category.
2. **Done January 1, 2027.** Terms date set to January 1, 2027. PR #762 merged as `76ba5c50`, production deployment `dpl_8R9QGA5JudFthsPFhmxgYoJbjMvM`.
3. **Done January 1, 2027.** The 18 approved museum Pages have the label. Checked live on a phone: all 18 open with the label and its line, no errors, sitemap still 779 Pages.

## Undo
Run the relabel tool with `--undo`, go back to `dpl_9fyVDZFMH3RRdNJF1gkYkr51ZAfE` (never `dpl_DU9MiTpYURfY1tbi4efUkuHueEQQ`), then run the DOWN plan in the migration header. Older code does not know the label, so put the old labels back first.

## Tests
`tests/migrations/black-institution-label.test.ts` (needs a local Postgres), `tests/relabel-508.test.ts`, `tests/ownership-label-text.test.ts`, `tests/full-layout-ally-label-472.test.ts`, `tests/card-category-chips.test.ts`, `tests/landmark-stories-461.test.ts`, `tests/create-listing-business.test.ts`, `tests/jsonld.test.ts`.
