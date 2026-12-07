# Ticket 330: Shares and Titles

**Status:** Merged #479 `eb854877` 2026-12-06. Code only, no migration. Preview checked before the merge: titles say the brand once on `/about`, `/for-business`, `/discover` and the founder letter; the letter shares with its own url, title and cover; robots.txt allows `/api/share-card/`.

## Why

The founder's final review before the Mon 7 freeze (2026-12-06) found three problems with how pages name themselves in a browser tab, in search results and when shared. The founder picked "Both 328 + 329". This is the second of those two; it is numbered 330 because 329 was already taken by The Collective spotlight.

## What Changes

| Problem | Seen on Preview | Fix |
| --- | --- | --- |
| The root title template `'%s \| The BLACQList'` wraps titles that already end with the brand. | "About \| The BLACQList \| The BLACQList", "For Business \| The BLACQList \| The BLACQList", "The List I Could Not Find \| The BLACQLight \| The BLACQList". | The suffix is removed from 64 titles across `app/`. Marketplace titles end "\| Marketplace". The home page keeps its full title (the template does not reach `app/page.tsx`); admin has its own template. |
| The root openGraph set `url` to the home page, and every page without its own openGraph inherited it. | The founder letter's `og:url` was `https://theblacqlist.com` with the generic title, so Facebook and LinkedIn would show and credit the home page. | The root no longer sets a url; the home page sets `url: '/'`. BLACQLight stories, guides and collections build their own share tags (title, description, own url, cover or default card; stories are `article` with a published time). |
| A page that sets its own openGraph replaces the root's whole object (Next.js does not deep-merge). | The city pages shared with no site name and no picture. | `lib/seo/share.ts`: `pageOpenGraph` and `pageTwitter` add the site name and the default card back. Both city page types use them. |
| robots.txt closed all of `/api/`, and `/sign-in/` (trailing slash) left `/sign-in` open. | X and LinkedIn could not fetch listing share images (`/api/share-card/listing/…`). | `allow: /api/share-card/`; `/onboarding`, `/sign-in`, `/sign-up`, `/verify-email` without the slash, so the page and anything under it are closed. |

## Wording Note

BLACQLight story tabs now read "Story Title | The BLACQList". The extra "| The BLACQLight" is gone; the page itself still says The BLACQLight.

## Tests

- `tests/share-titles-330.test.ts`: no route file outside home and admin has a title ending "| The BLACQList"; the root openGraph has no url; the home page sets its own; stories, guides and collections share as themselves; the helpers' output; robots allow and disallow lines.
- Existing guards still pass: `tests/example-route.test.ts` (robots, /example noindex), `tests/listing-seo.test.ts`.

## Rollout

1. CI green on the PR.
2. Preview: `/about`, `/for-business`, the founder letter and `/discover` say the brand once; the letter's `og:url` is its own; robots.txt shows the allow line.
3. Merge before the Mon 7 freeze. Send the new last-known-good to Ops.

**Rollback:** revert the PR. Nothing is stored.
