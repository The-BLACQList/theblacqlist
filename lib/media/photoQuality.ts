// =============================================================================
// Photo quality: is this photo or logo big enough to look sharp? (ticket 311)
// =============================================================================
// Founder pick (2026-12-03): warn, still allow. Only a truly tiny image is
// refused, here in the browser and again by POST /api/upload, which reads the
// size of the re-encoded image.
//
//   gallery   by the long side    >= 1920 sharp, >= 1200 good, < 1200 soft,
//                                  < 600 too small
//   logo      by the short side   >= 400 good, < 400 soft, < 150 too small;
//                                  more than 10% off square is noted
//   cover     by the long side    < 600 too small (the banner editor rates
//                                  the rest itself, lib/media/banner.ts)
//   video     by the short side   < 720 may look blurry; taller than wide
//                                  is noted. Never refused.
//
// Client-safe: no sharp, no server imports. lib/media/banner.ts
// (bannerQuality) is the model for the result shape.
// =============================================================================

/** A gallery photo this wide or wider (long side) is sharp on a large screen. */
export const GALLERY_SHARP_EDGE = 1920
/** At or above this long side a gallery photo looks good on most screens. */
export const GALLERY_GOOD_EDGE = 1200
/** Below this long side a gallery photo is refused. */
export const GALLERY_MIN_EDGE = 600

/** At or above this short side a logo looks good. */
export const LOGO_GOOD_EDGE = 400
/** Below this short side a logo is refused. */
export const LOGO_MIN_EDGE = 150
/** The logo size we suggest. */
export const LOGO_BEST_EDGE = 800

/** Below this long side a banner is refused. */
export const COVER_MIN_EDGE = 600

/** How far width / height may be from 1 before a logo is "not square". */
export const SQUARE_TOLERANCE = 0.1

/** The upload route's answer to a too-small image. */
export const IMAGE_TOO_SMALL_CODE = 'IMAGE_TOO_SMALL'

export type PhotoQualityLevel = 'sharp' | 'good' | 'soft' | 'too_small'
export type PhotoQualityRole = 'gallery' | 'logo'

export interface PhotoQuality {
  level: PhotoQualityLevel
  label: string
  tip: string | null
  /** Logos only: the image is not close to square. */
  notSquare?: boolean
}

const px = (n: number) => Math.round(n)

/** The refusal for a too-small image, or null when it is big enough. */
export function tooSmallTip(
  role: 'gallery' | 'logo' | 'cover',
  width: number,
  height: number
): string | null {
  const long = Math.max(width, height)
  const short = Math.min(width, height)
  const size = `${px(width)} × ${px(height)} pixels`
  if (role === 'logo') {
    return short < LOGO_MIN_EDGE
      ? `This logo is only ${size}. Choose one at least ${LOGO_MIN_EDGE} pixels on each side. A square ${LOGO_BEST_EDGE} × ${LOGO_BEST_EDGE} PNG looks best.`
      : null
  }
  if (role === 'cover') {
    return long < COVER_MIN_EDGE
      ? `This banner is only ${size}. Choose a photo at least ${COVER_MIN_EDGE} pixels wide. 2400 × 1200 looks best.`
      : null
  }
  return long < GALLERY_MIN_EDGE
    ? `This photo is only ${size}. Choose one at least ${GALLERY_MIN_EDGE} pixels on its longest side. ${GALLERY_SHARP_EDGE} pixels wide or larger looks best.`
    : null
}

/** True when width / height is more than SQUARE_TOLERANCE away from 1. */
export function isNotSquare(width: number, height: number): boolean {
  if (width <= 0 || height <= 0) return false
  // The small allowance keeps exactly 10% (880 × 800) on the square side of
  // the line, which floating point would otherwise tip over it.
  return Math.abs(width / height - 1) > SQUARE_TOLERANCE + 1e-9
}

/** How sharp a photo of this size will look in its place on the page. */
export function photoQuality(width: number, height: number, role: PhotoQualityRole): PhotoQuality {
  const small = tooSmallTip(role, width, height)

  if (role === 'logo') {
    const notSquare = isNotSquare(width, height)
    if (small) return { level: 'too_small', label: 'Too Small', tip: small, notSquare }
    if (Math.min(width, height) < LOGO_GOOD_EDGE) {
      return {
        level: 'soft',
        label: 'May Look Blurry',
        tip: `This logo is ${px(width)} × ${px(height)} pixels. A square image at least ${LOGO_GOOD_EDGE} × ${LOGO_GOOD_EDGE} pixels looks sharp, and ${LOGO_BEST_EDGE} × ${LOGO_BEST_EDGE} looks best.`,
        notSquare,
      }
    }
    return { level: 'good', label: 'Good', tip: null, notSquare }
  }

  if (small) return { level: 'too_small', label: 'Too Small', tip: small }
  const long = Math.max(width, height)
  if (long >= GALLERY_SHARP_EDGE) return { level: 'sharp', label: 'Sharp on Every Screen', tip: null }
  if (long >= GALLERY_GOOD_EDGE) {
    return {
      level: 'good',
      label: 'Good on Most Screens',
      tip: `For the sharpest photo, use one at least ${GALLERY_SHARP_EDGE} pixels wide.`,
    }
  }
  return {
    level: 'soft',
    label: 'May Look Blurry',
    tip: `This photo is ${px(width)} × ${px(height)} pixels, so it may look blurry on a large screen. Photos ${GALLERY_SHARP_EDGE} pixels wide or larger look sharpest.`,
  }
}

/** Below this short side an uploaded video may look blurry (720p). */
export const VIDEO_MIN_SHORT_EDGE = 720

export interface VideoNote {
  id: 'blurry' | 'vertical'
  label: string
  tip: string
}

/** Warnings for an uploaded video of this frame size. Empty when it is fine. */
export function videoQuality(width: number, height: number): VideoNote[] {
  const notes: VideoNote[] = []
  if (Math.min(width, height) < VIDEO_MIN_SHORT_EDGE) {
    notes.push({
      id: 'blurry',
      label: 'May Look Blurry',
      tip: `This video is ${px(width)} × ${px(height)} pixels. Videos filmed at 1080p look sharpest.`,
    })
  }
  if (height > width) {
    notes.push({
      id: 'vertical',
      label: 'Landscape Videos Fill Your Page Best',
      tip: 'This video is vertical. Turn your phone sideways when you film.',
    })
  }
  return notes
}

/** The short tips the Photo Tips box shows, and the owner help repeats. */
export const PHOTO_TIPS: readonly { id: string; title: string; text: string }[] = [
  { id: 'banner', title: 'Banner', text: '2400 × 1200 pixels, with the main subject in the middle.' },
  {
    id: 'gallery',
    title: 'Gallery',
    text: `Landscape photos, ${GALLERY_SHARP_EDGE} pixels wide or larger.`,
  },
  {
    id: 'logo',
    title: 'Logo',
    text: `A square ${LOGO_BEST_EDGE} × ${LOGO_BEST_EDGE} PNG, with a little space around the edges.`,
  },
  { id: 'light', title: 'Light', text: 'Daylight, or bright and even light.' },
  { id: 'filters', title: 'Editing', text: 'No heavy filters.' },
  { id: 'real', title: 'What to Show', text: 'Real photos of what you sell.' },
]
