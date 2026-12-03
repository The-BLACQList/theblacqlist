# Ticket 311: Photo Checks and Tips

**Status:** Merged #459 (`3031d4f`) 2026-12-03, founder "merge #457, #458 and #459". Prod deploy success; `/api/health` 200 and `/api/health/flows` 5/5. Code only, no migration.

## Why

Owners upload small or blurry photos, stretched logos and phone-shot vertical videos, and nothing told them before the page looked soft.

- The gallery drop zone said "JPEG, PNG, WebP or GIF · any size". The server stores JPEG, PNG and WebP only, at most 3 MB after the browser compresses it.
- Nothing checked a photo's or logo's size before upload, and `media_attachments.width` / `height` were never filled.
- On the chapters layout the logo had no `object-fit`, so a wide logo was squashed into its circle.

Founder pick (2026-12-03): **warn, still allow; only refuse truly tiny images.**

## What Changed

| Where | Change |
| --- | --- |
| `lib/media/photoQuality.ts` (new) | Client-safe rules. `photoQuality(width, height, 'gallery' \| 'logo')`: gallery by the long side (≥ 1920 sharp, ≥ 1200 good, < 1200 "May Look Blurry", < 600 too small); logo by the short side (≥ 400 good, < 400 soft, < 150 too small) plus `notSquare` when more than 10% off square. `tooSmallTip` (gallery, logo, cover: banner long side < 600) is the one refusal text for the browser and the server. `videoQuality` warns for a short side under 720 or a vertical video. `PHOTO_TIPS` is the tip list. |
| `lib/media/readMediaSize.ts` (new) | Reads a picked image's natural size, and a video's frame size and length from a hidden `<video>` (object URL revoked after). Null when the browser can't decode it; the server still backstops images. |
| `components/dashboard/QualityWarning.tsx` (new) | The yellow warning panel (laid out like `AiPurposeQuestion`): title, tip, Find a Creative, **Upload Anyway** and **Choose Another**. |
| `components/dashboard/MediaGrid.tsx` | Gallery: reads the original's size before compressing. Too small: refused with the tip and Find a Creative. Soft: the warning panel comes first, then the flyer question (AI check) or the real-photos tick as before; Upload Anyway uploads straight away when the tick is already given. Sharp or good: one quiet line under the preview. Drop zone now "JPEG, PNG or WebP · best 1920px wide or larger"; GIF dropped from the file input (see below). Collapsible **Photo Tips** box in the card header. "N of M Photos Used" above the upload (new `photoLimit` prop). "Upload Photo" and "Click to Choose a Photo" in Title Case. |
| `components/dashboard/LogoPanel.tsx` | Same check on pick (logo rules). Soft or off-square logos wait in the warning panel; off-square shows "Your logo is shown in a square and a circle. A square image looks best." with square and circle previews. Hint adds "800 × 800 looks best". |
| `app/api/upload/route.ts` | After `prepareImage`, gallery, cover and logo images under the minimum get **422 `IMAGE_TOO_SMALL`** with the same tip text. Post and team photos unchanged. |
| `lib/media/storeListingImage.ts` | Gallery rows now save the stored `width` and `height` (columns since the first schema; the site import gets them too). |
| `components/dashboard/VideoUploadField.tsx`, `VideoSection.tsx` | Video is checked before upload: under 720p or vertical shows the warning panel ("May Look Blurry", "Landscape Videos Fill Your Page Best"); never refused. Section shows "Video Tips: Landscape, 1080p, 30 to 90 seconds, steady camera, good light." and the soft Find a Creative line. |
| `components/listings/PageFinishView.tsx`, `app/dashboard/pages/[entityId]/media/page.tsx` | Pass the plan's photo limit (and the city to the video section). |
| `lib/ai/cue/owner/help.ts` | Photo help gives the same tips and numbers; "cover" is now "banner", as the dashboard says. |
| `components/entity-page/chapters/chapters.css` | `.cnav-id img` and `.s-id img` get `object-fit: contain`, so a wide logo keeps its shape. |

**GIF:** dropped from the gallery file input. `compressImage` does turn a GIF into a JPEG still, but an animated GIF silently losing its animation is a surprise, the server never stored GIF, and the drop-zone line now names exactly the three types the server keeps.

**Tests:**

- `tests/photo-quality.test.ts` (new, 16): thresholds, levels, square tolerance, `tooSmallTip` per role, video notes, tips, owner help numbers (no helper name, no "drafts"), wiring and the chapters CSS.
- `tests/upload-route.test.ts`: fixtures are now 800 × 800 (4 × 4 would be refused); new block for `IMAGE_TOO_SMALL` (gallery, logo, cover), soft photos still accepted, post and team unchanged, and `width` / `height` in the insert (stored size, so 3000 × 1500 saves 2400 × 1200).
- Also run: `banner`, `real-photos-300`, `owner-cue`, `ai-help-by-plan`, `team-members`, `storefront-follows-shop`, `media-import-remote-image`, `business-levels`, `edit-tabs`, `extra-buttons`, `owner-site-import`, `plan-job-lines`.

## Left As Is

- Banner files (`lib/media/banner.ts`, `BannerEditor.tsx`) belong to ticket 310. The server's banner minimum (long side < 600) is the only banner change here.
- Existing photos are not backfilled with `width` / `height`; only new gallery uploads (and site imports) save them.
- Video length is read but not warned about; the tips line says 30 to 90 seconds.
- The "N of M Photos Used" count includes photos hidden after a move to a lower plan, the same count the upload limit uses.
