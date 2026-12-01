# Ticket 300: Real Photos Rule

**Status:** Merged #444 (`5e4ddbe`) 2026-12-01, founder "merge, merge, and run the photo ban". Migration `20261210000000_real_photos.sql` applied to staging and prod 2026-12-01 (prod before the merge). Preview test 6/6 on staging. Follow-up in the PR: listing photos for a page that exists but is hidden from the uploader are refused (403).

## Why

The founder's rule (2026-12-01): "Users can use AI images for flyers and advertisements. Users cannot upload ai generated images to show off or represent products to be sold to people." Owners who need real photos should be pointed at the photographers and graphic designers already on The BLACQList, so customers get an accurate read on what they are buying.

The founder's pick: **by slot, plus an AI check.**

- Gallery photos must be real. Flyers and ads may be AI-made and go under Flyers & Ads.
- Team photos must be real. There is no flyer option.
- Banner, logo and post images are unchanged. AI is allowed there.

## What Changed

| Where | Change |
| --- | --- |
| `lib/media/provenance.ts` (new) | `checkProvenance(bytes)` reads the **original** file for AI markers. It returns `{ aiMade, signal, detail }`. The markers it looks for: an IPTC/C2PA DigitalSourceType (`trainedAlgorithmicMedia`, `compositeWithTrainedAlgorithmicMedia`), a known generator in XMP CreatorTool / tiff:Software / softwareAgent or in EXIF Software, and Stable Diffusion / ComfyUI settings in PNG text. It is a plain byte reader, not sharp, so the same code runs in the browser before compression. Both the canvas compression and `prepareImage` drop metadata, so the browser is the only place a dashboard upload's metadata still exists. |
| `lib/media/aiGenerators.ts` (new) | The generator list (Midjourney, DALL-E, Stable Diffusion, Firefly, Imagen, Ideogram, Leonardo, Flux, ChatGPT, NovelAI, Craiyon, Canva AI). Names are only checked in tool fields and as whole words, never in captions. |
| `lib/media/realPhotos.ts` (new) | The shared words and codes: the album name, the confirm label, error messages and report reasons. |
| `app/api/upload/route.ts` | **Gallery:** needs `confirm_real=1` (400 `CONFIRM_REAL_REQUIRED`), unless it is a flyer (`photo_purpose=promo`). If AI is found and it isn't a flyer, the route returns 422 `AI_IMAGE_NEEDS_PURPOSE`. A flyer is saved under **Flyers & Ads** with `ai_made = true`. **Team:** AI returns 422 `AI_IMAGE_NOT_ALLOWED`. **Banner, logo, post:** unchanged. The route checks the bytes it receives and also takes the browser's `ai_hint=1`. The hint can only make an upload stricter. |
| `lib/media/storeListingImage.ts` | New `flyer` and `aiMade` options. `ai_made` is only written when true, so uploads keep working before the migration runs. |
| `lib/media/importRemoteImage.ts` | Gallery photos imported from a website get the same check. An AI hit is filed under Flyers & Ads with `ai_made = true`, never dropped. |
| Migration `20261210000000_real_photos.sql` | `media_attachments.ai_made boolean not null default false`. `moderation_queue` type CHECK gains `photo_report` and `review_report`. |
| `components/dashboard/MediaGrid.tsx` | The checkbox "These are real photos of my business, products or work." Upload stays off until it is ticked. The browser checks the original file. If it looks AI-made, the owner is asked **"This Looks AI-Made. Is It a Flyer or Ad?"**: **Yes, Flyer or Ad** uploads it to Flyers & Ads; **No** clears it and shows Find a Creative. A server 422 brings up the same question. A new line explains the rule and links to `/guidelines#real-photos`. |
| `components/dashboard/FindACreative.tsx` (new) | "Need Real Photos or a Designer?" links to Photographers (`photography`) and Graphic Designers (`graphic-design`). It uses `/discover/<city>?category=…` when the page has a city, otherwise `/discover?category=…`. The full box shows after "No"; a soft one-line version sits under the gallery upload, the banner panel and the post image. |
| `lib/listings/finishData.ts`, `PageFinishView.tsx` | Pass the page's city slug to the photos card. |
| `components/dashboard/TeamManager.tsx` | Checks the original file and sends `ai_hint`. The route's message ("Team photos show real people…") shows as the error. |
| `BannerEditor.tsx`, `PostsManager.tsx` | A soft Find a Creative line. |
| `lib/listings/entityPage.ts`, `types/index.ts` | `GalleryImage.aiMade`, from a separate fail-soft read (like albums). Before the migration, photos still show, just untagged. |
| `EntityMediaGallery.tsx` (stack layout) | An **AI-Made** tag on the tile and in the lightbox. **Report This Photo** in the lightbox, on live pages only. |
| Chapters layout (`model.ts`, `parts.tsx`) | **AI-Made** appears in the glide caption. A **Report a Photo** button under the glide opens a picker covering every gallery photo. It shows on live pages only, and not to the owner. |
| `components/entity-page/ReportPhoto.tsx` (new) | The report form (Not a Real Photo / Doesn't Match What's Sold / Offensive, plus an optional note), the picker and the tag. |
| `lib/actions/media/reportPhoto.ts` (new) | Signed in only, 10 an hour per account. The photo must be approved and on a published page. One open report per person per photo. Writes `moderation_queue` (`photo_report`, details `{ media_id, reason, note }`). Offensive reports get priority 1. |
| `app/admin/reports/page.tsx` | A **Photo Reports** filter. Each report shows the photo, the reason, the note and the reporter's ID. |
| `lib/actions/admin/removeReportedPhoto.ts` (new), `RemoveReportedPhotoAction.tsx` | **Remove Photo** asks once, then deletes the row and the file, clears the banner if it was that photo, resolves every open report on it, writes `remove_reported_photo` to the audit log, and refreshes the page. |
| `lib/security/rate-limit.ts` | New `photo_report` bucket. |
| Tickets 222 / 223 | Notes that the Shop reuses `provenance.ts` and must keep `photo_report` in the CHECK. |

**What stays as it is:**

- Photos are never called "verified", and nothing promises customers that every photo is checked. The check is a nudge. It catches images that still carry AI metadata. A photo with no metadata counts as unknown and is allowed, which is the normal case for phone photos. That gap is why customers can report a photo.
- Banners, logos and post images can be AI-made.
- Existing photos are not re-checked. Their `ai_made` stays false.

**Tests:**

- `tests/media-provenance.test.ts`: 15 tests. Fixtures are built in the test: C2PA, an XMP DigitalSourceType, a Firefly CreatorTool, EXIF Midjourney, a WebP DALL-E, Stable Diffusion and ComfyUI PNGs. Negatives: a plain phone photo, no metadata, captions, Snapseed, and truncated bytes.
- `tests/upload-route.test.ts`: 10 new tests (53 total). Confirm missing, the AI 422, the hint, a flyer saved with the album and `ai_made`, team blocked, banner/logo/post allowed, and stored bytes with no EXIF.
- `tests/media-import-remote-image.test.ts`: 2 new tests (8 total). An AI site photo goes to Flyers & Ads; a banner is never checked.
- `tests/real-photos-300.test.ts`: 16 tests. The report action (sign-in, fields, limits, dedupe, priority), Remove Photo (admin only, banner cleared, every report closed, audit log, photo already gone), the flyer question, Find a Creative links and the AI-Made tag.

## Left As Is

- **Guidelines page lines.** `/guidelines#real-photos` comes from ticket 299. Lines for Flyers & Ads and Report This Photo go in after 299 merges. This ticket only links there.
- **Ticket 303's migration must keep `photo_report`** in the `moderation_queue` type CHECK. Both 300 and 303 redefine the CHECK. This one already lists `review_report`, so either can run second. Ticket 221 (Shop) has the same note.
- **The Flyers & Ads album chip** only shows on Growth+, like every album. The AI-Made tag shows on every plan. The system album doesn't count against the album limit.
- **Reporting needs an account.** A signed-out visitor gets "Sign in to report a photo." with a link. This avoids Turnstile on a small form and gives the admin someone to follow up with.
- **Form field name.** It is `photo_purpose=promo`, not the plan's `purpose`, because `purpose` already means the document kind on the verification bucket.
- **Site import** files AI hits under Flyers & Ads but doesn't yet tell the owner it did.
- **Stripped metadata** gets past the check. Reports and admin review cover that.
- **Photos placed outside the glide** in the chapters layout (the hero, interludes) can be reported through the picker, which lists every gallery photo. The banner itself isn't reportable.
