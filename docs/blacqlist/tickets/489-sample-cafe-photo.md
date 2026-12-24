# 489: The sample café's cover photo has no artwork in it

**Founder, 23 Dec 2026:** "yes, build Add an Update and swap the café photo".

The sample café page (`/example/storefront`) opened with a photo that had a painting on the wall. Someone else made that painting, so it should not sit in pictures we use to promote The BLACQList. The new cover has no artwork, signs, names or people.

## What changes

| Where | Before | After |
| --- | --- | --- |
| Sample café cover | `cafe-cover.webp` | `cafe-main-room.webp`, by Zoshua Colah on Unsplash (Unsplash License) |
| Its description for screen readers | "The café's main room and pastry counter" | "The café's main room, with round marble tables beside tall windows" |
| For Business, Storefront sample card | `sample-storefront.webp`, showing the old cover | `sample-storefront-cafe.webp`, showing the new cover. New file name so no cached copy of the old one is served |

The old file is deleted. Credits: `lib/example/photoCredits.ts` and `docs/blacqlist/design/example-image-licenses.md`.

## Not in this ticket

- The staging listing "Demo — Sample & Co." keeps the old cover until the founder OKs a refresh.
- Marketing posts that already show the old cover are Marketing's to replace.

## Release

Marketing checks the photo and its description first. Then the founder-approved merge on green checks, and the new For Business screenshot goes to Marketing.
