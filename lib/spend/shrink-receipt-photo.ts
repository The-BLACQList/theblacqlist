/**
 * Big phone photos, made smaller in the browser before they're sent (ticket 297).
 *
 * The receipt goes up inside a server action, and Vercel refuses a request body
 * over about 4.5 MB before the action runs. A phone photo is often 3 to 8 MB,
 * so the shopper saw a plain failure with no reason. Here a big photo is
 * redrawn as a JPEG of at most `MAX_PIXELS`, which keeps a full receipt
 * readable (for people and for Read My Receipt) at well under the limit.
 *
 * - Small files go as they are, so screenshots keep every pixel.
 * - A PDF is never touched.
 * - If the browser can't open the photo (a HEIC outside Safari, say), or the
 *   result isn't smaller, the original goes and the size check still applies.
 * - Redrawing drops the photo's EXIF data, location included.
 *
 * The browser steps (`decode`, `encode`) are passed in, so every rule here is
 * tested in tests/receipt-photo-shrink-297.test.ts.
 */

import { MAX_RECEIPT_BYTES } from './receipt-input'

/** Photos at or under this size are sent as they are. */
export const SHRINK_ABOVE_BYTES = 1.5 * 1024 * 1024

/** About 5 megapixels: 1936 × 2582 for a 3:4 phone photo. */
export const MAX_PIXELS = 5_000_000

/** JPEG quality for the redrawn photo. */
export const SHRINK_QUALITY = 0.85

/** Halve the pixels and try again, at most this many times, while still too big. */
const MAX_TRIES = 3

const SHRINKABLE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'])

export function needsShrink(file: Pick<File, 'type' | 'size'>): boolean {
  return SHRINKABLE.has(file.type) && file.size > SHRINK_ABOVE_BYTES
}

/** The size to draw at: the same shape, at most `maxPixels`, never larger. */
export function fitWithin(
  width: number,
  height: number,
  maxPixels: number = MAX_PIXELS
): { width: number; height: number } {
  const area = width * height
  if (area <= maxPixels) return { width, height }
  const scale = Math.sqrt(maxPixels / area)
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  }
}

/** `IMG_0412.HEIC` → `IMG_0412.jpg`. */
export function jpegName(name: string): string {
  const base = name.replace(/\.[^./\\]+$/, '')
  return `${base || 'receipt'}.jpg`
}

export interface DecodedPhoto {
  width: number
  height: number
  /** Releases the decoded pixels. */
  close?: () => void
}

export interface ShrinkSteps<P extends DecodedPhoto = DecodedPhoto> {
  /** Opens the photo upright (EXIF orientation applied); throws when it can't. */
  decode: (file: File) => Promise<P>
  /** Draws it at `width` × `height` as a JPEG; null when the browser can't. */
  encode: (photo: P, width: number, height: number, quality: number) => Promise<Blob | null>
}

/**
 * A smaller copy of `file` when it's a big photo the browser can open,
 * otherwise `file` itself. Never throws.
 */
export async function shrinkReceiptPhoto<P extends DecodedPhoto>(
  file: File,
  steps: ShrinkSteps<P>
): Promise<File> {
  if (!needsShrink(file)) return file
  let photo: P | null = null
  try {
    photo = await steps.decode(file)
    let maxPixels = MAX_PIXELS
    let best: Blob | null = null
    for (let i = 0; i < MAX_TRIES; i++) {
      const { width, height } = fitWithin(photo.width, photo.height, maxPixels)
      const blob = await steps.encode(photo, width, height, SHRINK_QUALITY)
      if (!blob) break
      if (!best || blob.size < best.size) best = blob
      if (blob.size <= MAX_RECEIPT_BYTES) break
      maxPixels /= 2
    }
    if (!best || best.size >= file.size) return file
    return new File([best], jpegName(file.name), {
      type: 'image/jpeg',
      lastModified: file.lastModified,
    })
  } catch {
    return file
  } finally {
    photo?.close?.()
  }
}

/** The real browser steps: `createImageBitmap` and a canvas. */
export const browserShrinkSteps: ShrinkSteps<DecodedPhoto & { bitmap: ImageBitmap }> = {
  async decode(file) {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    return { bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
  },
  async encode(photo, width, height, quality) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    // White under a PNG's clear pixels, or they turn black in a JPEG.
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, width, height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(photo.bitmap, 0, 0, width, height)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    )
    // Frees the canvas memory now; iOS caps the total across a page.
    canvas.width = 0
    canvas.height = 0
    return blob
  },
}
