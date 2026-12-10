# Ticket 355: Product Photos, a Real Main Photo Plus Styled Images

**Phase:** V1.5 · **Priority:** P1 · **Status:** Decided (docs). The code ships inside 222 and 223 when the Shop opens.
**Depends on:** 222, 223, 300
**Gates:** none now; this change is docs only. At build time, 222's migration carries the new columns.
**Decision record:** founder, 2026-12-10, a photo workshop. Every pick was the recommended option.

## Why

The founder asked for two things that seemed to pull against each other.

- **Real pictures:** every product for sale must have real pictures of the item.
- **Staging:** sellers must not be stopped from staging their products the way Amazon allows. That covers lifestyle shots, people using the item and infographics.

The 2026-11-13 rule (pick 4) and ticket 222 allowed only real photos and refused any AI-tagged file. That fails sellers who stage their products, and it loses real photos the check flags by mistake.

## The founder's picks (2026-12-10)

1. **Photo set.**
   - Every product needs a real **Main** photo and at least 1 more **Real** photo, such as the back, a detail or something for size.
   - Up to 6 more images can be **Styled**: lifestyle shots, people using the item, flat-lays, infographics and size charts. That makes 8 in all.
   - Each variant that looks different needs its own real photo.
2. **AI in Styled images.**
   - The item must come from the seller's real photo.
   - AI may build the scene, background or text around the item, but never make or change the item.
   - Fully AI-made images are refused.
3. **When the check flags a photo.**
   - In a Main or Real slot, the seller is asked "This Looks AI-Edited. Move It to Styled Images?" **Yes** moves it to Styled. **No** sends it to a person for review, and it stays hidden until then.
   - A fully AI-made image is refused in every slot, with links to local photographers and designers (Find a Creative, ticket 312).
4. **Proof.**
   - The seller ticks a box on each real photo. We store who ticked it and when.
   - The founder reviews each seller's first 3 products (223).
   - When an item is reported or picked for a spot check, the seller sends a private **Proof Photo** within 7 days: the item next to a handwritten note with the shop name and that day's date. If they don't, the item is hidden.

## The rule, in plain words

- **Real photo:** a photo of the exact item being sold, taken by the seller or their photographer.
  - Crop, light, colour and background cleanup are fine.
  - The item itself must not be changed.
- **Main photo:**
  - It is shown first everywhere: the Shop tile, Discover, share cards and the product page.
  - The item is the clear subject.
  - It has no added text, badges or logos.
  - Any background works. A white background is not required: it would be unfair to makers and would add cost for no gain to the shopper.
- **Styled image:**
  - Lifestyle shots, people using the item, flat-lays, infographics and size charts.
  - The item shown must be the real item. AI may make the scene around it, never the item.
  - Props that are not included are fine.
  - Infographics must not claim features the item doesn't have.
- **Never allowed:**
  - fully AI-made images of the item;
  - AI mockups, such as a design placed on a generated shirt or model;
  - photos of a different item, or another seller's or a brand's photos;
  - stock photos of the item.

## Fairness

- **Same rules for every seller.** OK and not-OK examples sit in the policy and in the editor tips.
- **Warn, then hold, and refuse only what is clearly AI-made.**
  - A real photo the check wrongly flags is never lost: the seller moves it to Styled or asks for a review.
  - Refusals happen only on a strong signal (the table below).
- **The check only flags. A person decides** every hold, removal and strike, as in 300 and 303.
- **One appeal** by reply within 14 days, as in 303.
- **Find a Creative** links are shown wherever the seller is told no.
- **Proof Photos are private.**
  - Only admins can see them. They are never public.
  - They are deleted 90 days after the case closes.
  - Asking for one is not a strike. Missing the 7-day deadline hides the item, with no strike.
- **Calm labels for shoppers.**
  - Styled images get a small "Styled" tag in the photo viewer.
  - The gallery always opens on the Main photo.
  - Photos are never called "Verified" or "Confirmed" (DR-004).

## How the check maps to the picks

`checkProvenance` (`lib/media/provenance.ts`) already returns `{ aiMade, signal, detail }`. For 222, the verdict gains a `kind`:

- **`generated`:**
  - DigitalSourceType `trainedAlgorithmicMedia`;
  - a generator that only makes images from scratch, named in XMP or EXIF or PNG settings: Midjourney, DALL-E, Stable Diffusion/ComfyUI, Imagen, Ideogram, Leonardo.Ai, Flux, NovelAI or Craiyon.
- **`edited`:**
  - DigitalSourceType `compositeWithTrainedAlgorithmicMedia`;
  - a tool that also edits real photos: Adobe Firefly, ChatGPT or Canva AI.

The split lives as a flag on each entry in `AI_GENERATORS` in `lib/media/aiGenerators.ts`. `compositeWithTrainedAlgorithmicMedia` is checked first, so a Photoshop Generative Fill file reads as `edited`.

| What the check finds                        | Main or Real slot                                                                                                                           | Styled slot                                            |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Nothing, or no metadata (most phone photos) | Accepted                                                                                                                                    | Accepted                                               |
| `edited`                                    | "This Looks AI-Edited. Move It to Styled Images?" **Yes** moves it to Styled. **No** saves it as `review_status = held`, hidden and queued. | Accepted, and the verdict is stored                    |
| `generated`                                 | Refused, 422 `AI_IMAGE_REJECTED`, with Find a Creative                                                                                      | Refused, 422 `AI_IMAGE_REJECTED`, with Find a Creative |

Metadata can be removed, so the check is only one layer. The tick, the founder's review of first products, spot checks, reports and Proof Photos cover what it can't see.

## Build notes for 222 and 223

**Schema (222's migration):** `product_images` gains:

- `kind` (`main` | `real` | `styled`);
- `provenance` (the verdict, including `kind`);
- `review_status` (`ok` | `held` | `removed`);
- `real_confirmed_at` and `real_confirmed_by`.

**Product editor (222):**

- Slots are labelled Main Photo, Real Photo and Styled Image.
- Each real photo gets its own tick, replacing the per-batch tick.
- The Move to Styled question reuses MediaGrid's flyer question (`components/dashboard/MediaGrid.tsx`).
- Photo size checks come from `lib/media/photoQuality.ts`.

**Publish gate (222):** a physical product can't publish without all of these:

- a real Main photo;
- 1 more real photo;
- a real photo for each variant that looks different.

**Proof Photos (223):**

- A private `product_proof_requests` table with its own private bucket, readable by admins only.
- The 7-day timer hides the item when it runs out.
- Proof Photos are deleted 90 days after the case closes.

**Admin queue (223):**

- Held photos and Proof Photos join the review screen.
- Actions are Approve, Move to Styled, Remove and Request Proof.
- Report This Listing gains the reason "Doesn't Match the Item".

**Public pages (217):**

- The gallery opens on the Main photo.
- Styled images carry the "Styled" tag.

**Shop go-live:** the Guidelines `#real-photos` section and Terms get a short Shop paragraph. Nothing public changes before then.

**Digital products:** unchanged. `digital-products-policy.md` already allows AI scenes, and any preview of what is inside the file must be real.

## Docs changed by this ticket

- `222-product-editor-photos-provenance.md` and `223-product-review-reports-strikes.md`, with the build notes above.
- `docs/blacqlist/legal/marketplace/product-photo-policy.md`: Styled images, the Main photo, Proof Photos and the check table. It still says "[Needs professional review]".
- `docs/blacqlist/legal/marketplace/seller-agreement.md` §10.3.
