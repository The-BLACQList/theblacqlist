// =============================================================================
// The banner (listings.cover_image_path): sizes, quality and the crop
// =============================================================================
// One 2:1 banner is shown in many shapes, each trimmed by object-cover:
//
//   page, computer   about 2.6:1 (TemplateHero, centred: trims top and bottom)
//   page, phone      about 1:1 (centred; the full page sets it 45% down, and its
//                    name panel covers the bottom ~35%, chapters.css)
//   Discover card    3:2 (EntityCard, centred; also Search and home rows)
//   map card         4:3
//   share card       photo slot about 0.83:1 (lib/share/listingCard.tsx, centred)
//
// The part of the banner every one of them shows is BANNER_SAFE_ZONE: the
// middle 40% across and 20 to 60% down. So owners crop to 2:1 and keep faces
// and key details inside it (ticket 310 shows it as a dashed box).
//
// A cropped banner is stored at up to 2400 x 1200 (the stored size cap,
// lib/media/prepareImage.ts) under listings/{id}/cover/. Like an uploaded
// cover, it has no media row and never counts toward the plan's photos.
//
// Client-safe: no sharp, no server imports.
// =============================================================================

/** Width over height of a cropped banner. */
export const BANNER_RATIO = 2

/** The widest a stored banner gets (IMAGE_MAX_EDGE in prepareImage). */
export const BANNER_MAX_WIDTH = 2400

/** At or above this width the banner is sharp on a large screen. */
export const BANNER_SHARP_WIDTH = 1920

/** Below this width the banner looks soft on a computer. */
export const BANNER_MIN_WIDTH = 1200

/** Screen shapes (width / height) of the business page's banner. */
export const SCREEN_RATIOS = { computer: 2.6, phone: 1 } as const

/**
 * The photo's box in the other two full page looks (ticket 325), at its
 * narrowest, measured on the Preview 2026-12-06. A narrower box crops more of
 * a 2:1 banner, so the narrowest one is the frame worth previewing.
 * - Side by Side: 0.87 on a computer at 1280 wide (1.07 at 1440, 1.22 on a
 *   375 phone, where the photo sits on top).
 * - Photo First: 0.8 on a 375 phone. On a computer the photo runs full width
 *   (1.74 at 1280, 1.96 at 1440), inside the Big Cover frames.
 */
export const LOOK_PHOTO_RATIOS = { split: 0.87, photo: 0.8 } as const

/**
 * The part of a 2:1 banner every place shows (0 to 1 across and down the
 * banner): keep faces and key details inside it.
 */
export const BANNER_SAFE_ZONE = { x0: 0.3, x1: 0.7, y0: 0.2, y1: 0.6 } as const

/**
 * Where the banner appears, previewed from the same crop. Ticket 325: one
 * frame per page look. Big Cover is the wide computer frame; Side by Side and
 * Photo First show the photo in a squarer box beside or above the name.
 */
export interface BannerPreview {
  id: 'computer' | 'phone' | 'split' | 'photo' | 'card' | 'share'
  label: string
  /** Width / height of the box it fills. */
  ratio: number
  /** How far down (0 to 1) the box takes its slice; 0.5 is centred. */
  anchorY?: number
}

export const BANNER_PREVIEWS: readonly BannerPreview[] = [
  { id: 'computer', label: 'Big Cover (Computer)', ratio: SCREEN_RATIOS.computer },
  { id: 'phone', label: 'Big Cover (Phone)', ratio: SCREEN_RATIOS.phone, anchorY: 0.45 },
  { id: 'split', label: 'Side by Side (Computer)', ratio: LOOK_PHOTO_RATIOS.split },
  { id: 'photo', label: 'Photo First (Phone)', ratio: LOOK_PHOTO_RATIOS.photo },
  { id: 'card', label: 'Discover Card', ratio: 1.5 },
  { id: 'share', label: 'Share Card', ratio: 0.83 },
]

/** The suggested size, in words. */
export const BANNER_SIZE_TIP = `A wide photo, at least ${BANNER_SHARP_WIDTH} × ${BANNER_SHARP_WIDTH / BANNER_RATIO} pixels`

/** The best and smallest sharp sizes, for the banner panel. */
export const BANNER_SIZE_GUIDE = `Best size ${BANNER_MAX_WIDTH} × ${BANNER_MAX_WIDTH / BANNER_RATIO} (at least ${BANNER_SHARP_WIDTH} × ${BANNER_SHARP_WIDTH / BANNER_RATIO}).`

export type BannerQualityLevel = 'sharp' | 'good' | 'soft'

export interface BannerQuality {
  level: BannerQualityLevel
  label: string
  tip: string | null
}

/**
 * How sharp a banner of `width` source pixels looks on a large screen. The
 * width is what the crop covers in the original photo, not the file's size.
 */
export function bannerQuality(width: number): BannerQuality {
  if (width >= BANNER_SHARP_WIDTH) return { level: 'sharp', label: 'Sharp on every screen', tip: null }
  if (width >= BANNER_MIN_WIDTH) {
    return {
      level: 'good',
      label: 'Good on most screens',
      tip: `For the sharpest banner, use a photo at least ${BANNER_SHARP_WIDTH} pixels wide.`,
    }
  }
  return {
    level: 'soft',
    label: 'May look blurry on a computer',
    tip: `This is ${Math.round(width)} pixels wide. Use a photo at least ${BANNER_SHARP_WIDTH} pixels wide, or zoom out.`,
  }
}

export interface Size {
  width: number
  height: number
}

/** A rectangle in the source photo's pixels. */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** The largest 2:1 area of a photo, before any zoom. */
export function fullCrop(source: Size): Size {
  const width = Math.min(source.width, source.height * BANNER_RATIO)
  return { width, height: width / BANNER_RATIO }
}

export const MAX_ZOOM = 4

/**
 * The 2:1 crop at `zoom` (1 = as large as the photo allows), centred on
 * `center` (0 to 1 across and down the photo), kept inside the photo.
 */
export function bannerCrop(source: Size, zoom: number, center: { x: number; y: number }): Rect {
  const z = Math.min(MAX_ZOOM, Math.max(1, Number.isFinite(zoom) ? zoom : 1))
  const full = fullCrop(source)
  const width = full.width / z
  const height = full.height / z
  const clamp = (v: number, max: number) => Math.min(Math.max(0, v), Math.max(0, max))
  const cx = Number.isFinite(center.x) ? center.x : 0.5
  const cy = Number.isFinite(center.y) ? center.y : 0.5
  return {
    x: clamp(cx * source.width - width / 2, source.width - width),
    y: clamp(cy * source.height - height / 2, source.height - height),
    width,
    height,
  }
}

/** The centre of `crop`, as 0 to 1 across and down the photo. */
export function cropCenter(source: Size, crop: Rect): { x: number; y: number } {
  return {
    x: (crop.x + crop.width / 2) / source.width,
    y: (crop.y + crop.height / 2) / source.height,
  }
}

/**
 * The part of `crop` a box of `ratio` (width / height) shows, the way
 * object-cover does: trimming the long sides, centred across and `anchorY`
 * (0 to 1, like object-position) down.
 */
export function visibleArea(crop: Rect, ratio: number, anchorY = 0.5): Rect {
  const cropRatio = crop.width / crop.height
  if (ratio >= cropRatio) {
    const height = crop.width / ratio
    return { x: crop.x, y: crop.y + (crop.height - height) * anchorY, width: crop.width, height }
  }
  const width = crop.height * ratio
  return { x: crop.x + (crop.width - width) / 2, y: crop.y, width, height: crop.height }
}

/**
 * The part of a 2:1 banner a box of `ratio` shows, as 0 to 1 across and down
 * the banner (the same shape as BANNER_SAFE_ZONE).
 */
export function bannerShownPart(
  ratio: number,
  anchorY = 0.5
): { x0: number; x1: number; y0: number; y1: number } {
  const area = visibleArea({ x: 0, y: 0, width: BANNER_RATIO, height: 1 }, ratio, anchorY)
  return {
    x0: area.x / BANNER_RATIO,
    x1: (area.x + area.width) / BANNER_RATIO,
    y0: area.y,
    y1: area.y + area.height,
  }
}

/**
 * CSS that shows `area` of the photo filling a box of the same shape, with the
 * photo as the box's background.
 */
export function backgroundFor(source: Size, area: Rect): { backgroundSize: string; backgroundPosition: string } {
  const pct = (v: number) => `${Math.round(v * 1000) / 1000}%`
  const sizeX = (source.width / area.width) * 100
  const sizeY = (source.height / area.height) * 100
  const spareX = source.width - area.width
  const spareY = source.height - area.height
  const posX = spareX > 0 ? (area.x / spareX) * 100 : 50
  const posY = spareY > 0 ? (area.y / spareY) * 100 : 50
  return { backgroundSize: `${pct(sizeX)} ${pct(sizeY)}`, backgroundPosition: `${pct(posX)} ${pct(posY)}` }
}

/** The stored size of a crop: its own pixels, never enlarged, at most 2400 wide. */
export function bannerOutputSize(crop: Rect): Size {
  const width = Math.max(1, Math.round(Math.min(crop.width, BANNER_MAX_WIDTH)))
  return { width, height: Math.max(1, Math.round(width / BANNER_RATIO)) }
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

/** True for a banner the owner uploaded for this listing (not a gallery photo). */
export function isUploadedBannerPath(listingId: string, path: string | null | undefined): boolean {
  if (!path || !new RegExp(`^${UUID}$`, 'i').test(listingId)) return false
  return new RegExp(`^listings/${listingId}/cover/${UUID}\\.(jpg|png|webp)$`, 'i').test(path)
}

/**
 * Of a site's photos, the one to suggest as the banner: the first wide enough
 * to stay sharp, else the first photo.
 */
export function pickBannerPhoto<T extends { kind: string; width: number | null }>(photos: readonly T[]): T | null {
  const real = photos.filter((p) => p.kind === 'photo')
  return real.find((p) => (p.width ?? 0) >= BANNER_MIN_WIDTH) ?? real[0] ?? null
}
