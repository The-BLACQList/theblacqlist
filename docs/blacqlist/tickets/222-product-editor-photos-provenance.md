# Ticket 222: Product editor, photo uploads with an AI provenance check and attestation

**Phase:** V1.5 · **Priority:** P1 · **Status:** Merged into `staging/shop` (#517, 17b3d356), 2026-12-11; migration `20261223000000` applied to staging only
**Depends on:** 221
**Gates:** planned with no migration beyond 221, but 355 needed one: `20261223000000_product_editor.sql` (slots, held photos, per-photo real tick, `looks_different`, `made_with_ai`, the media-ready check), staging only, GATE-DATA for prod. Behind `FEATURE_CART` for the seller dashboard entry point. A new dependency for C2PA parsing, if one is used, needs its licence noted in the PR.
**Decision record:** founder, 2026-11-13, pick 4. "Physical products cannot be represented with AI generated images." The rule is uploads only, no pasted URLs, an attestation, a provenance check, review of the first products, then spot checks.
**Ticket 300 (2026-12-01):** `lib/media/provenance.ts` now exists, built for gallery photos. It is a plain byte reader (no sharp, so it also runs in the browser before compression) returning `{ aiMade, signal, detail }`. Reuse it for the `product` role instead of writing a second one; the fixtures are built in `tests/media-provenance.test.ts`.
**Ticket 355 (founder, 2026-12-10):** a real Main photo + 1 more real photo, then up to 6 Styled images (lifestyle, in use, infographics). AI-edited files in a real slot get "Move It to Styled Images?" instead of a 422; only fully AI-made files are refused. Where this ticket and 355 differ, **355 wins**.

## Why

The current product form (`components/marketplace/ProductForm`, actions in `lib/actions/marketplace/*`) takes an external image URL and has no zod schema. Sellers need one simple screen to sell: photos, price, options, stock, shipping and returns.

## Scope

In:
- **The editor** at `/dashboard/products/new` and `/[id]/edit`, rebuilt as on round 3 board R3-6:
  - **Type:** Physical or Digital.
  - **Basics:** title, description, department and type (from 211), and tags.
  - **Photos (355):** up to 8, with alt text, in three slot kinds: **Main Photo** (real, required, always first), **Real Photo** (at least 1 more) and **Styled Image** (up to 6: lifestyle, in use, infographics, size charts). Drag to reorder within the rules; the Main photo stays first.
    - For a physical product, each real photo has its own tick: "This is a real photo of this item. Any edits are limited to crop, light, colour and background cleanup." Stored as `real_confirmed_at` and `real_confirmed_by`. The version text lives in `lib/marketplace/photoPolicy.ts`.
    - **Publish gate:** no physical product publishes without a real Main photo, 1 more real photo, and a real photo of each variant that looks different.
  - **Options and stock:**
    - up to 2 options, which generate variant rows;
    - each row has price, SKU, stock or Unlimited, and Active;
    - a low-stock alert field.
  - **Shipping profile** for physical products: pick one or create one inline.
  - **Return policy:** days, with presets None (defects only), 14 and 30, plus a note. The platform minimum is shown as fixed text.
  - **Restricted items:** if the department or type is food, cosmetics, children's or supplements, show the matching attestation from `prohibited-and-restricted-items.md`.
  - **Digital:** file upload to `product-files` (allowlist pdf, zip, epub, mp3, wav, mp4, png, jpg; 200 MB cap), plus a "Made with AI" disclosure toggle as the digital policy defines it.
- **The server actions** `createProduct`, `updateProduct` and `archiveProduct` are rewritten with zod `.strict()`. They follow `lib/actions/dashboard/deals.ts`: FormData in, `{ error, fieldErrors }` out, integer cents.
  - Seller edits never touch `review_status` or `approved_*`.
  - Saving a product from a `new` seller sets `review_status = pending` and queues it, per 223.
  - A `trusted` seller's save is approved, and 1 in 10 is queued as a spot check.
  - Archiving hides a product; nothing is deleted.
- **The upload route.** `app/api/upload/route.ts` gets a `product` role, and `lib/media/provenance.ts` is new:
  - The provenance check reads the **original bytes before** `lib/media/prepareImage.ts` strips metadata. It looks for:
    - a C2PA manifest or JUMBF box with an assertion `digitalSourceType` of `trainedAlgorithmicMedia` or `compositeWithTrainedAlgorithmicMedia`;
    - IPTC/XMP `Iptc4xmpExt:DigitalSourceType` with the same values;
    - EXIF/XMP `Software` or `CreatorTool` matching a maintained list of known generators, kept in `lib/media/aiGenerators.ts`.
  - **The verdict gains a `kind` (355):** `generated` (`trainedAlgorithmicMedia`, or a from-scratch generator in `aiGenerators.ts`) or `edited` (`compositeWithTrainedAlgorithmicMedia`, or a tool that also edits real photos: Adobe Firefly, ChatGPT, Canva AI). Each `AI_GENERATORS` entry gets that flag.
  - **On a physical product:**
    - `generated` in any slot returns 422 `AI_IMAGE_REJECTED` with "This image looks fully AI-made, so it can't show a physical product." plus Find a Creative links (312).
    - `edited` in a Main or Real slot returns 422 `AI_IMAGE_NEEDS_SLOT`; the editor asks "This Looks AI-Edited. Move It to Styled Images?" **Yes** re-sends it as Styled. **No** re-sends it with `hold=1`, saved as `review_status = held`, hidden and queued for 223.
    - `edited` in a Styled slot is accepted.
  - A digital product accepts any verdict and records it.
  - The verdict is stored on `product_images.provenance`; the slot on `product_images.kind` (`main` | `real` | `styled`).
  - `unknown` means no metadata, which is the normal case for phone photos after sharing. It's allowed, and review and spot checks catch the rest. The PR and the photo policy say so plainly: the check catches tagged images, not every AI image.
  - Keep `lib/security/file-signature.ts` checks and `prepareImage` resizing as they are.
  - **Never store the original bytes.** Only the `prepareImage` output is stored, so EXIF GPS location in sellers' photos never reaches the public. A test asserts that a stored product image has no GPS tags.
- **No pasted image URLs** for products. The `cover_image_url` field is no longer written.

Out:
- The review queue UI (223) and bulk CSV import.

## Checks

- **Unit tests for `provenance.ts`** use fixtures in `tests/fixtures/provenance/`:
  - a C2PA-signed image with `trainedAlgorithmicMedia`: `generated`, refused in every slot;
  - an IPTC `compositeWithTrainedAlgorithmicMedia` image: `edited`, asks to move in a real slot, accepted as Styled;
  - an image with a from-scratch generator `Software` tag (Midjourney): `generated`;
  - an image with an editing tool tag (Firefly): `edited`;
  - a plain camera JPEG, which is clean;
  - a stripped PNG, which is unknown.
- **The zod schemas** reject unknown fields, negative stock, a price of 0, more than 2 options, more than 8 photos and more than 6 Styled images.
- **A seller can't approve their own product** by posting extra fields.
- **E2E:** a seller creates a physical product with 2 sizes and stock, uploads a clean photo with the attestation, and the product shows as "In review".
- **Publish gate (355):** a product with only a Main photo, or with a variant that looks different and has no real photo, can't publish.
- **E2E (355):** an AI-edited file in the Main slot → Move to Styled → it shows as Styled; the same file with No → held, not public.

## Build Notes (2026-12-11)

- **Where:** `/dashboard/products/new` saves a draft, then `/dashboard/products/[id]/edit` has Photos, Download Files (digital), and the form with Send for Review, Save Draft and Archive. Both wait for `FEATURE_CART`. The old `ProductForm` is gone.
- **The check catches tagged images, not every AI image.** It reads C2PA, IPTC and EXIF/XMP marks. A file with no marks passes, and review and spot checks (223) catch the rest. The photo policy says the same (product-photo-policy.md, "What the check does and does not do").
- **No new dependency.** `lib/media/provenance.ts` reads the bytes itself, so there is no C2PA library to license.
- **Photo order** uses Move Up and Move Down buttons rather than drag, with Main kept first.
- **Review fields** are never read from the form. The zod schemas are `.strict()`, and `review_status` is written only from the review decision. A render test checks every field the editor sends is one the schema knows. It caught a stray radio name that would have refused every save.
- **Digital files** upload straight from the browser to private storage through a one-time signed URL (200 MB is past what a Server Action takes), then the server checks the type, size and hash before the file counts.
- **Checks:** unit tests in `tests/product-editor.test.ts`, migration tests in `tests/migrations/product-editor.test.ts`, and `e2e/product-editor.spec.ts` for both e2e flows above (passed locally against staging; CI doesn't run it).
