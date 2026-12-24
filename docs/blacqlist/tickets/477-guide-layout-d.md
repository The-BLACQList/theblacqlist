# 477: Guide layout D: photo cover, takeaways, jump links, figures and an end band

**Founder, 23 Dec 2026:** picked D, Magazine-Led Blend, from board v3.1 (https://claude.ai/artifact/Rjv2Ah2WYXsRHqngSGyPwB). Cover: notebook and laptop. Body 18px for long reads. Sign-off "Find and Be Found." Draft copy OK as drawn, tweaks on Preview. Plan: `docs/blacqlist/product/guide-layout-d-plan.md`.

## What to build

- **New marks in editorial bodies,** parsed in `lib/editorial/inline.ts` and shown by `EditorialRichTextDisplay`:
  - `![alt](/images/editorial/x.webp "caption")`. Only paths that pass `EDITORIAL_PATH` (`lib/editorial/cover.ts`); anything else shows as plain text. `next/image`, lazy, with a fixed aspect ratio so nothing shifts.
  - `:::summary` (the 01/02/03 takeaways), `:::tip` (Try This, a gold-ruled aside), `:::compare` (vague vs specific, with the founder's leads "And then there's this." / "And this one."), `:::pull` (one oversized pull quote).
  - Bodies without these marks show exactly as before.
- **Guide and BLACQLight pages** (`app/(public)/guides/[slug]/page.tsx`, `app/(public)/blacqlight/[slug]/page.tsx`):
  - photo cover with a title panel, when the body has a `:::summary`;
  - "In This Guide" jump links: 2×4, no wrapping, 44px targets, sticky on desktop. On the phone, a 48px fold that is a real `<button>` with `aria-expanded`;
  - drop cap on the first section;
  - the Long-Read Body: Inter 400, 18/1.6 from 1024px, 16/1.6 below;
  - the review-form figure, with three numbered notes placed on the image.
- **End band, on every guide:** dark `#08080A` band, kit gold button (`#C4A065`, `#08080A` text, rounded-full, Lucide arrow-right), the search-bar crop as a link with `aria-hidden` and `tabindex="-1"`, and "Find and Be Found." This replaces the gold-on-white bold buttons at `guides/[slug]/page.tsx:158–164`.
- **Assets:** product crops (review form, owner reply, Discover search) re-shot from staging sample data, saved as WebP in `public/images/editorial/`. The photos are already there.
- **Data:** the reviews guide body in `scripts/seed-editorial-launch.ts`, plus `qa/guide-layout-477/update-guide.mjs` modelled on the 471 script (dry run, `--target`, `--yes`, a rollback JSON first). The body carries the interim line: "Soon you'll be able to add an update under your review. You won't have to erase your original experience or change your rating."

## Creative's build notes (v3 re-check)

- The phone "In This Guide" row is a real button.
- Check the in-between widths, from 390 to 1440: the form notes sit at `left:-40px` and the pull quote has a fixed 380px margin on the board. Neither may cause sideways scroll.
- Board notes (blue pills, the banner, yellow notes) are not built.

## Checks

- Vitest:
  - each new mark;
  - image paths outside `EDITORIAL_PATH`, and unsafe paths, show as text;
  - old bodies render the same.
- `tsc --noEmit --incremental false`; eslint on changed files.
- Preview walk at 390, 768, 1024 and 1440:
  - images load with alt text;
  - no layout shift and no sideways scroll;
  - jump links land;
  - the end button is gold on black;
  - "Start Here" and the founder letter still look right.
- Ship order: founder OK on the PR, then a check-in with the Account session, then merge. Prod data only after a separate OK.

## Status

- Built 23 Dec 2026. The reviews guide on staging has the new body and cover; production is untouched.
- The layout turns on when a body has a `:::summary`. Other guides keep their text and get the new end band.
- Differences from the board, for the founder to see on the Preview:
  - guides with no `:::end` of their own close with "See Who's on The BLACQList" and "Explore Businesses";
  - those guides also have an "All Guides" text link;
  - on desktop, "In This Guide" stays pinned as a slim bar once the reader is past it.
- Checked on staging data at 390, 768, 1024 and 1440: pictures, alt text, jump links, pinned bar, end button, no layout shift, no sideways scroll. Safari and iPhone not checked.
