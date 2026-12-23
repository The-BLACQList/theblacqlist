# Product Photo Policy

> **Disclaimer:** This output is informational and does not constitute legal advice. Requirements vary by jurisdiction, business type, and product specifics. Consult a licensed attorney for guidance applicable to your situation before relying on any of the following.

**Status:** Draft. [Needs professional review]. Not live.
**Last updated:** 2026-12-10 (ticket 355: Styled images, Main photo, Proof Photos)
**Audience:** sellers once approved, the founder as reviewer, and whoever builds the photo upload and report flows. Counsel for the review notes.
**Depends on:** `seller-agreement.md` (sections 10.3, 17, 21), `digital-products-policy.md` (AI imagery for digital products), Terms §4 and §6.

---

## The rule

Every physical product is shown with real photos of the actual item, uploaded by you. You may also add Styled images, such as lifestyle shots, the item in use and infographics, as long as the item in them is your real item. AI must never create or change the item.

Each product has up to 8 images:

| Slot | What goes there | Required |
|---|---|---|
| **Main Photo** | A real photo of the item. Shown first everywhere: Shop tiles, Discover, share cards and the product page | Yes, 1 |
| **Real Photo** | More real photos: the back, a detail, something that shows size, each variant | At least 1 |
| **Styled Image** | Lifestyle shots, people using the item, flat-lays, infographics, size charts | Optional, up to 6 |

**The Main photo:**
- the item is the clear subject;
- no added text, badges or logos;
- any background is fine, including a natural one; a white background is not required.

**Styled images:**
- the item shown must be your real item, from your own photo;
- AI may build the scene, background or text around it, but never make or change the item;
- props that don't come with the item are fine, but the description must make clear what is included;
- infographics must not claim features the item doesn't have.

Shoppers see a small "Styled" tag on Styled images in the photo viewer.

"The actual item" means the product as the shopper will receive it: the same model, design, colour and materials. `[Assumption]` It does not have to be the exact unit that ships, but if units vary, such as handmade or vintage pieces, the photo must show the range honestly or the exact piece.

Each variant that looks different, such as a different colour, needs its own real photo. A product can't be published without it.

Digital products follow `digital-products-policy.md` instead.

## What is allowed and what is not

**In Main and Real photos:**

| Allowed | Not allowed |
|---|---|
| Your own photo of the product, or one your photographer took | AI-generated images of the product |
| Cropping and straightening | AI mockups, such as a design placed on a generated shirt or model |
| Lighting, exposure and colour correction that keeps true colour | Generated scenes or backgrounds (use a Styled image for those) |
| Cleaning up or removing the background, as long as the product itself is not changed | AI changes to the product, such as removing flaws, changing shape, adding parts or changing colour |
| Removing dust or lint from the background | Stock photos or manufacturer images of a different item |
| A photo of the product in use, taken by you | Photos of a sample that is better than what ships |
| | Added text, badges or logos on the Main photo |
| | Someone else's photo used without permission |

**In Styled images:**

| Allowed | Not allowed |
|---|---|
| A real photo of the item in a staged scene, with a model, or on a flat-lay | A fully AI-made image of the item |
| A real photo of the item placed on an AI-made or designed background or scene | AI changes to the item itself |
| Infographics and size charts built around a real photo | Claims the item can't back up, such as features, sizes or certifications |
| Your logo, text and a border | Stock photos or another seller's or brand's photos of the item |

If you are not sure, ask before you upload: does the shopper see what they will get? If not, don't use it.

## What you confirm for each photo

When you upload a Main or Real photo, you tick a box for that photo. Suggested text, following the Shop copy rules:

> "This is a real photo of this item. Any edits are limited to crop, light, colour and background cleanup."

We record the confirmation, the time and the account that made it. Styled images don't need the tick, but the rules above still apply.

## How we check

1. **Metadata check at upload.** We read each file for signs it was made or changed by AI:
   - C2PA content credentials that show a generative AI action;
   - the IPTC DigitalSourceType field, for values such as `trainedAlgorithmicMedia` and `compositeWithTrainedAlgorithmicMedia`;
   - EXIF and XMP software tags that name a known image generator.

   What happens depends on the signal and the slot:

   | What the check finds | Main or Real photo | Styled image |
   |---|---|---|
   | Nothing, or no metadata | Posted | Posted |
   | Signs of AI editing (for example `compositeWithTrainedAlgorithmicMedia`, or an editing tool such as Adobe Firefly) | We ask "This Looks AI-Edited. Move It to Styled Images?" Yes moves it. No holds it for review, not posted, until a person decides | Posted |
   | Signs it was fully AI-made (for example `trainedAlgorithmicMedia`, or a generator such as Midjourney) | Refused, with links to local photographers and designers | Refused, with the same links |

   Some phone and editing tools add AI markers for allowed edits, such as background removal. That is why an AI-edited file is held for a person, never refused.

2. **Founder review.** The founder reviews each seller's first 3 products before they show in Shop.

3. **Spot checks.** After that, we spot-check products, more often for sellers with reports.

4. **Shopper reports.** Each product page has "Report this listing". A shopper can say why, including "Doesn't Match the Item". We review each report.

5. **Proof Photos.** After a report, or as a spot check, we may ask for a Proof Photo: the item next to a handwritten note with your shop name and that day's date. Upload it from your dashboard within 7 days.
   - Only our admins see it. It is never shown to shoppers, and we delete it 90 days after the case closes.
   - Being asked is not a strike.
   - If you don't send it in 7 days, the item is hidden until you do. There is no strike for that alone.

**What the check does and does not do.** Metadata can be removed, and a clean file is not proof that a photo is real. The check is one signal. Your confirmation and our reviews are the others. We must never tell shoppers that photos are "verified" or "confirmed" real. `[Needs professional review]` Any shopper-facing wording about photos should say what we require, not what we guarantee. Suggested line: "Sellers show real photos of physical products."

## Enforcement ladder

| Step | What happens |
|---|---|
| Held at upload | The photo is held for review. Nothing else happens. We approve it, move it to Styled Images, or remove it. If it breaks the rule, it is removed with a note telling you why. No strike for a held photo you did not publish |
| First upheld breach on a live product | The product is hidden until you replace the photo. One strike |
| Second upheld breach | The product is hidden. One strike. Your next 3 products go back to founder review |
| Third upheld breach within 6 months (founder, 2026-11-16) | Third strike. Selling is suspended (Seller Agreement 21.1) |
| Clear deception | Using images of a different item to sell something else, or a pattern of AI images, can lead to immediate suspension (Seller Agreement 21.2) and refunds to affected shoppers |

**Strikes.** A strike counts when we uphold a report or our own finding. Strikes from all Shop policies add up together. Strikes drop off 6 months after they were given (founder, 2026-11-16).

**Appeals.** Reply to the notice within 14 days `[Assumption]` with an original photo file or other proof. If we reverse a decision, the strike is removed.

**Refunds.** A shopper who received something that does not match the photos can open a "not as described" case under `returns-refunds-buyer-protection.md`.

## Rights in photos

You must own the photos or have permission to use them (Seller Agreement 17.1). Photos of people need their consent. You give us the licence in Seller Agreement 17.2 to show them.

## Review notes

| # | Point | Rating |
|---|---|---|
| PH1 | The rule is stricter than the law requires. The risk it reduces is FTC Act §5 deception and "not as described" disputes. Counsel to confirm the wording, and that no shopper-facing copy implies a guarantee | Medium |
| PH2 | Reading C2PA, IPTC and EXIF metadata is processing of data in seller files. Photo metadata can include GPS location. Strip location data before photos are published, and mention it in the privacy addendum | Medium |
| PH3 | Whether a physical product whose printed design is AI-generated art, such as a print or T-shirt, needs a disclosure like digital products. Not covered by the founder's decisions | Founder, counsel |
| PH4 | Assumed numbers: appeal window. Strike window and expiry decided 2026-11-16: 6 months | Founder decision (appeal window) |
| PH5 | Proof Photos: a private image of the seller's item and handwriting, kept 90 days after the case closes. Add it to the privacy addendum and the retention list. The 7-day hide is a listing action, not a penalty; counsel to confirm the wording | Medium |
| PH6 | Styled images with an AI-made scene: whether shopper copy or the "Styled" tag must say more under FTC Act §5. Founder decision 2026-12-10 is the "Styled" tag, with the item always real | Low |
