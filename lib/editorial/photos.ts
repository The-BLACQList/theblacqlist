// What the photo-cover layout (ticket 477) needs to know about our own files in
// public/images/editorial. Separate from PHOTO_FOCAL (lib/design/surfaces.ts):
// those values are tuned for 16:9 and card crops, these for the 2.25:1 band.

/** Focal points for the 2.25:1 band. Literal classes so Tailwind keeps them. */
const WIDE_FOCAL: Readonly<Record<string, string>> = {
  '/images/editorial/notebook-and-laptop.webp': 'object-[50%_5%] md:object-[50%_8%]',
  '/images/editorial/braiding-chair.webp': 'object-[50%_12%]',
  '/images/editorial/afrofuturist-bookshop.webp': 'object-[70%_30%] md:object-[50%_4%]',
}

/** Alt text for a photo used as a cover. There is no column for one. */
const COVER_ALT: Readonly<Record<string, string>> = {
  '/images/editorial/notebook-and-laptop.webp':
    'A person on a sofa writing in a notebook, a laptop on their lap',
}

/** Real pixel sizes of the product pictures, so the page never shifts as they load. */
export const SCREEN_SIZE: Readonly<Record<string, readonly [number, number]>> = {
  '/images/editorial/screen-review-form.webp': [1184, 952],
  '/images/editorial/screen-review-form-phone.webp': [1122, 1518],
  '/images/editorial/screen-owner-reply.webp': [1188, 568],
  '/images/editorial/screen-owner-reply-phone.webp': [1020, 1107],
  '/images/editorial/screen-discover-search.webp': [1060, 370],
}

export const wideFocal = (src: string): string => WIDE_FOCAL[src] ?? ''
export const coverAlt = (src: string): string => COVER_ALT[src] ?? ''
