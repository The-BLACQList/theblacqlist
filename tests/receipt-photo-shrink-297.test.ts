import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { MAX_RECEIPT_BYTES, RECEIPT_TOO_BIG } from '@/lib/spend/receipt-input'
import {
  MAX_PIXELS,
  SHRINK_ABOVE_BYTES,
  fitWithin,
  jpegName,
  needsShrink,
  shrinkReceiptPhoto,
  type DecodedPhoto,
  type ShrinkSteps,
} from '@/lib/spend/shrink-receipt-photo'

// Ticket 297: big phone photos are made smaller in the browser before upload.

const MB = 1024 * 1024

function file(size: number, type = 'image/jpeg', name = 'IMG_0412.JPG') {
  return new File([new Uint8Array(size)], name, { type, lastModified: 1_700_000_000_000 })
}

/** Fake browser steps: the JPEG weighs `bytesPerPixel` per pixel drawn. */
function steps(
  photo: DecodedPhoto = { width: 3024, height: 4032 },
  bytesPerPixel = 0.25
): ShrinkSteps & { draws: Array<[number, number]>; closed: () => number } {
  const draws: Array<[number, number]> = []
  let closed = 0
  return {
    draws,
    closed: () => closed,
    decode: async () => ({ ...photo, close: () => void closed++ }),
    encode: async (_p, width, height) => {
      draws.push([width, height])
      return new Blob([new Uint8Array(Math.round(width * height * bytesPerPixel))], {
        type: 'image/jpeg',
      })
    },
  }
}

describe('the limit', () => {
  it('stays under what Vercel lets through (about 4.5 MB)', () => {
    expect(MAX_RECEIPT_BYTES).toBe(4 * MB)
    expect(RECEIPT_TOO_BIG).toBe('File must be under 4 MB.')
  })
})

describe('needsShrink', () => {
  it('only takes big photos', () => {
    expect(needsShrink(file(SHRINK_ABOVE_BYTES + 1))).toBe(true)
    expect(needsShrink(file(SHRINK_ABOVE_BYTES))).toBe(false)
    for (const type of ['image/png', 'image/webp', 'image/heic', 'image/heif']) {
      expect(needsShrink(file(5 * MB, type))).toBe(true)
    }
  })

  it('never touches a PDF', () => {
    expect(needsShrink(file(9 * MB, 'application/pdf'))).toBe(false)
  })
})

describe('fitWithin', () => {
  it('keeps the shape and stays under the pixel cap', () => {
    const { width, height } = fitWithin(3024, 4032)
    expect(width * height).toBeLessThanOrEqual(MAX_PIXELS)
    expect(width / height).toBeCloseTo(3024 / 4032, 2)
  })

  it('keeps a long narrow receipt tall enough to read', () => {
    const { width, height } = fitWithin(1200, 9000)
    expect(height).toBeGreaterThan(6000)
    expect(width).toBeGreaterThan(800)
  })

  it('never makes a photo larger', () => {
    expect(fitWithin(1000, 1500)).toEqual({ width: 1000, height: 1500 })
  })
})

describe('jpegName', () => {
  it('swaps the ending for .jpg', () => {
    expect(jpegName('IMG_0412.HEIC')).toBe('IMG_0412.jpg')
    expect(jpegName('receipt.from.store.png')).toBe('receipt.from.store.jpg')
    expect(jpegName('photo')).toBe('photo.jpg')
    expect(jpegName('.heic')).toBe('receipt.jpg')
  })
})

describe('shrinkReceiptPhoto', () => {
  it('sends a big phone photo as a smaller JPEG', async () => {
    const s = steps()
    const big = file(6 * MB, 'image/heic', 'IMG_0412.HEIC')
    const out = await shrinkReceiptPhoto(big, s)
    expect(out).not.toBe(big)
    expect(out.type).toBe('image/jpeg')
    expect(out.name).toBe('IMG_0412.jpg')
    expect(out.size).toBeLessThanOrEqual(MAX_RECEIPT_BYTES)
    expect(s.draws).toHaveLength(1)
    expect(s.closed()).toBe(1)
  })

  it('tries smaller until it fits', async () => {
    const s = steps({ width: 3024, height: 4032 }, 1.2)
    const out = await shrinkReceiptPhoto(file(9 * MB), s)
    expect(s.draws.length).toBeGreaterThan(1)
    expect(out.size).toBeLessThanOrEqual(MAX_RECEIPT_BYTES)
  })

  it('leaves small files and PDFs alone without opening them', async () => {
    const s = steps()
    const decode = vi.spyOn(s, 'decode')
    const small = file(MB)
    const pdf = file(3 * MB, 'application/pdf', 'receipt.pdf')
    expect(await shrinkReceiptPhoto(small, s)).toBe(small)
    expect(await shrinkReceiptPhoto(pdf, s)).toBe(pdf)
    expect(decode).not.toHaveBeenCalled()
  })

  it('keeps the original when the browser can’t open it', async () => {
    const big = file(6 * MB, 'image/heic')
    const out = await shrinkReceiptPhoto(big, {
      decode: async () => {
        throw new Error('HEIC not supported')
      },
      encode: async () => null,
    })
    expect(out).toBe(big)
  })

  it('keeps the original when the browser can’t draw it', async () => {
    const big = file(6 * MB)
    expect(await shrinkReceiptPhoto(big, { ...steps(), encode: async () => null })).toBe(big)
  })

  it('keeps the original when the copy isn’t smaller', async () => {
    const big = file(2 * MB)
    expect(await shrinkReceiptPhoto(big, steps({ width: 3024, height: 4032 }, 5))).toBe(big)
  })
})

describe('the photo field', () => {
  const src = readFileSync(
    path.resolve(__dirname, '../components/spend/ReceiptPhotoField.tsx'),
    'utf8'
  )

  it('shrinks before the form gets the file, and only hands on the latest choice', () => {
    expect(src).toContain('shrinkReceiptPhoto(chosen, browserShrinkSteps)')
    expect(src).toContain('if (choice !== choiceRef.current) return')
  })

  it('names the new limit', () => {
    expect(src).toContain('a PDF must be under 4 MB')
    expect(src).not.toContain('10 MB')
  })
})
