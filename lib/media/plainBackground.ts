// =============================================================================
// Does a photo sit on a plain background? (import auto-fill, 2026-12-18)
// =============================================================================
// A store's product shots are usually the item on white or one flat colour;
// lifestyle and model shots are busy at the edges. The Shopify import uses
// this to suggest which Styled photos look like the real item. It is only a
// hint: the owner still ticks each photo before it moves to Main or Real.
//
// How: shrink to 64 × 64 (transparency becomes white), then look at a strip
// around the edge. Plain when most of the strip is near white, or when the
// strip is one flat colour.
// =============================================================================

import sharp from 'sharp'

const SIZE = 64
const STRIP = 6
/** Every channel at or above this counts as near white. */
const NEAR_WHITE = 225
const NEAR_WHITE_SHARE = 0.85
/** Brightness spread across the strip, 0–255, under which it counts as flat. */
const FLAT_SPREAD = 14

export async function isPlainBackground(bytes: Buffer): Promise<boolean> {
  try {
    const { data, info } = await sharp(bytes, { failOn: 'none' })
      .flatten({ background: '#ffffff' })
      .resize(SIZE, SIZE, { fit: 'fill' })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const channels = info.channels
    let count = 0
    let white = 0
    let sum = 0
    let sumSq = 0
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (x >= STRIP && x < SIZE - STRIP && y >= STRIP && y < SIZE - STRIP) continue
        const at = (y * SIZE + x) * channels
        const r = data[at]!
        const g = data[at + 1] ?? r
        const b = data[at + 2] ?? r
        if (r >= NEAR_WHITE && g >= NEAR_WHITE && b >= NEAR_WHITE) white++
        const light = 0.299 * r + 0.587 * g + 0.114 * b
        sum += light
        sumSq += light * light
        count++
      }
    }
    if (count === 0) return false
    if (white / count >= NEAR_WHITE_SHARE) return true
    const mean = sum / count
    const spread = Math.sqrt(Math.max(0, sumSq / count - mean * mean))
    return spread <= FLAT_SPREAD
  } catch {
    return false
  }
}
