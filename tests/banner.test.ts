// The banner: quality rules, the 2:1 crop, previews, and the wiring that keeps
// the photo as sharp as the source allows.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  BANNER_MAX_WIDTH,
  BANNER_PREVIEWS,
  BANNER_SAFE_ZONE,
  BANNER_SIZE_GUIDE,
  backgroundFor,
  bannerCrop,
  bannerOutputSize,
  bannerQuality,
  bannerShownPart,
  cropCenter,
  fullCrop,
  isUploadedBannerPath,
  pickBannerPhoto,
  visibleArea,
} from '@/lib/media/banner'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const ID = '0b7c6f3e-1d2a-4c5b-9e8f-7a6b5c4d3e2f'

describe('bannerQuality', () => {
  it('rates by the width the crop covers', () => {
    expect(bannerQuality(2400).level).toBe('sharp')
    expect(bannerQuality(1920).level).toBe('sharp')
    expect(bannerQuality(1500).level).toBe('good')
    expect(bannerQuality(1500).tip).toMatch(/1920/)
    expect(bannerQuality(900).level).toBe('soft')
    expect(bannerQuality(900).tip).toMatch(/900 pixels wide/)
  })
})

describe('the crop', () => {
  const wide = { width: 4000, height: 3000 }
  const tall = { width: 1200, height: 1600 }

  it('starts as the largest 2:1 area', () => {
    expect(fullCrop(wide)).toEqual({ width: 4000, height: 2000 })
    expect(fullCrop(tall)).toEqual({ width: 1200, height: 600 })
    expect(fullCrop({ width: 3000, height: 1000 })).toEqual({ width: 2000, height: 1000 })
  })

  it('zooms in around the centre and never leaves the photo', () => {
    expect(bannerCrop(wide, 1, { x: 0.5, y: 0.5 })).toEqual({ x: 0, y: 500, width: 4000, height: 2000 })
    expect(bannerCrop(wide, 2, { x: 0.5, y: 0.5 })).toEqual({ x: 1000, y: 1000, width: 2000, height: 1000 })
    expect(bannerCrop(wide, 2, { x: 0, y: 1 })).toEqual({ x: 0, y: 2000, width: 2000, height: 1000 })
    expect(bannerCrop(wide, 99, { x: 0.5, y: 0.5 }).width).toBe(1000)
    expect(bannerCrop(wide, Number.NaN, { x: Number.NaN, y: 0.5 }).width).toBe(4000)
  })

  it('cropCenter gives back a centre the crop can reach', () => {
    const crop = bannerCrop(wide, 2, { x: 0, y: 0 })
    expect(cropCenter(wide, crop)).toEqual({ x: 0.25, y: 1 / 6 })
  })

  it('a phone shows the middle of the crop, a computer trims top and bottom', () => {
    const crop = { x: 0, y: 0, width: 2000, height: 1000 }
    const phone = visibleArea(crop, 1)
    expect(phone).toEqual({ x: 500, y: 0, width: 1000, height: 1000 })
    const computer = visibleArea(crop, 2.5)
    expect(computer).toEqual({ x: 0, y: 100, width: 2000, height: 800 })
  })

  it('visibleArea slides a wide box down by anchorY, like object-position', () => {
    const crop = { x: 0, y: 0, width: 2000, height: 1000 }
    expect(visibleArea(crop, 4, 0)).toEqual({ x: 0, y: 0, width: 2000, height: 500 })
    expect(visibleArea(crop, 4, 1)).toEqual({ x: 0, y: 500, width: 2000, height: 500 })
    // A narrow box always uses the full height, whatever the anchor.
    expect(visibleArea(crop, 1, 0.2)).toEqual({ x: 500, y: 0, width: 1000, height: 1000 })
  })

  it('backgroundFor places that area in a box of its shape', () => {
    const css = backgroundFor({ width: 4000, height: 2000 }, { x: 1000, y: 500, width: 2000, height: 1000 })
    expect(css).toEqual({ backgroundSize: '200% 200%', backgroundPosition: '50% 50%' })
    const whole = backgroundFor({ width: 2000, height: 1000 }, { x: 0, y: 0, width: 2000, height: 1000 })
    expect(whole.backgroundPosition).toBe('50% 50%')
  })

  it('stores the crop at its own pixels, up to 2400 wide, never enlarged', () => {
    expect(bannerOutputSize({ x: 0, y: 0, width: 4000, height: 2000 })).toEqual({ width: BANNER_MAX_WIDTH, height: 1200 })
    expect(bannerOutputSize({ x: 0, y: 0, width: 1500, height: 750 })).toEqual({ width: 1500, height: 750 })
  })
})

describe('safe zone and previews (ticket 310)', () => {
  const close = (got: { [k: string]: number }, want: { [k: string]: number }) => {
    for (const [k, v] of Object.entries(want)) expect(got[k]).toBeCloseTo(v, 4)
  }

  it('bannerShownPart gives the part of a 2:1 banner each shape shows', () => {
    close(bannerShownPart(2), { x0: 0, x1: 1, y0: 0, y1: 1 })
    close(bannerShownPart(1), { x0: 0.25, x1: 0.75, y0: 0, y1: 1 })
    close(bannerShownPart(1.5), { x0: 0.125, x1: 0.875, y0: 0, y1: 1 })
    close(bannerShownPart(0.83), { x0: 0.2925, x1: 0.7075, y0: 0, y1: 1 })
    close(bannerShownPart(4), { x0: 0, x1: 1, y0: 0.25, y1: 0.75 })
    close(bannerShownPart(4, 0), { x0: 0, x1: 1, y0: 0, y1: 0.5 })
  })

  it('previews each page look, a Discover card and a share card (ticket 325)', () => {
    expect(BANNER_PREVIEWS.map((p) => p.label)).toEqual([
      'Big Cover (Computer)',
      'Big Cover (Phone)',
      'Side by Side (Computer)',
      'Photo First (Phone)',
      'Discover Card',
      'Share Card',
    ])
    expect(BANNER_PREVIEWS.map((p) => p.ratio)).toEqual([2.6, 1, 0.87, 0.8, 1.5, 0.83])
  })

  it('every preview shows the whole safe zone', () => {
    const z = BANNER_SAFE_ZONE
    for (const p of BANNER_PREVIEWS) {
      const part = bannerShownPart(p.ratio, p.anchorY)
      expect(part.x0, p.id).toBeLessThanOrEqual(z.x0)
      expect(part.x1, p.id).toBeGreaterThanOrEqual(z.x1)
      expect(part.y0, p.id).toBeLessThanOrEqual(z.y0)
      expect(part.y1, p.id).toBeGreaterThanOrEqual(z.y1)
    }
  })

  it('stays above the name panel on the full page on phones (bottom ~35% covered)', () => {
    expect(BANNER_SAFE_ZONE.y1).toBeLessThanOrEqual(0.65)
  })

  it('the safe zone is centred across, in the middle 40%', () => {
    expect(BANNER_SAFE_ZONE).toEqual({ x0: 0.3, x1: 0.7, y0: 0.2, y1: 0.6 })
  })

  it('the panel states the best and smallest size', () => {
    expect(BANNER_SIZE_GUIDE).toBe('Best size 2400 × 1200 (at least 1920 × 960).')
  })
})

describe('isUploadedBannerPath', () => {
  it('accepts only this listing’s cover folder', () => {
    const file = '1f2e3d4c-5b6a-4789-8a7b-6c5d4e3f2a1b'
    expect(isUploadedBannerPath(ID, `listings/${ID}/cover/${file}.jpg`)).toBe(true)
    expect(isUploadedBannerPath(ID, `listings/${ID}/gallery/${file}.jpg`)).toBe(false)
    expect(isUploadedBannerPath(ID, `listings/${ID}/cover/../x/${file}.jpg`)).toBe(false)
    expect(isUploadedBannerPath(ID, `listings/other/cover/${file}.jpg`)).toBe(false)
    expect(isUploadedBannerPath('not-a-uuid', `listings/not-a-uuid/cover/${file}.jpg`)).toBe(false)
    expect(isUploadedBannerPath(ID, null)).toBe(false)
  })
})

describe('pickBannerPhoto', () => {
  const p = (url: string, kind: string, width: number | null) => ({ url, kind, width })

  it('suggests the first photo wide enough to stay sharp', () => {
    expect(pickBannerPhoto([p('logo', 'logo', 3000), p('a', 'photo', 600), p('b', 'photo', 1600)])?.url).toBe('b')
  })

  it('falls back to the first photo, and to none', () => {
    expect(pickBannerPhoto([p('a', 'photo', 600), p('b', 'photo', null)])?.url).toBe('a')
    expect(pickBannerPhoto([p('logo', 'logo', 3000)])).toBeNull()
  })
})

describe('wiring', () => {
  it('the Photos card shows the banner, its quality and the crop', () => {
    const grid = read('components/dashboard/MediaGrid.tsx')
    expect(grid).toContain('<BannerPanel')
    expect(grid).toContain('<BannerCropDialog')
    expect(grid).toContain('Use as Banner')
    // Uploads keep up to the stored size, not 1920.
    expect(grid).toMatch(/compressImage\(file: File, maxPx = 2400, quality = 0\.9\)/)
  })

  it('the crop dialog draws the safe zone box, the four previews and the no-text tip', () => {
    const editor = read('components/dashboard/BannerEditor.tsx')
    expect(editor).toContain('Keep Faces and Key Details Here')
    expect(editor).toContain('BANNER_SAFE_ZONE')
    expect(editor).toMatch(/BANNER_PREVIEWS\.map/)
    expect(editor).toMatch(/visibleArea\(crop, p\.ratio, p\.anchorY\)/)
    expect(editor).toContain('No text or logos on the banner. They get cut off on phones.')
    expect(editor).toContain('{BANNER_SIZE_GUIDE} A landscape photo with the main subject')
  })

  it('a crop is drawn from the original and uploaded as the cover, outside the photo count', () => {
    const editor = read('components/dashboard/BannerEditor.tsx')
    expect(editor).toContain("fd.append('media_role', 'cover')")
    expect(editor).toContain("imageSmoothingQuality = 'high'")
    expect(editor).toMatch(/setBannerAction\(\{ listingId, path \}\)/)
    const store = read('lib/media/storeListingImage.ts')
    expect(store).toMatch(/const isGallery = role === 'gallery'/)
  })

  it('the banner action checks the owner and the path, and cleans up the old banner', () => {
    const action = read('lib/actions/dashboard/setBanner.ts')
    expect(action).toContain("'use server'")
    expect(action).toMatch(/\.eq\('owner_user_id', owner\.user\.id\)/)
    expect(action).toContain('isUploadedBannerPath(listingId, path)')
    expect(action).toContain('isUploadedBannerPath(listingId, previous)')
  })

  it('the page serves the banner at quality 90', () => {
    expect(read('next.config.ts')).toMatch(/qualities: \[75, 90\]/)
    expect(read('components/entity-page/templates/TemplateHero.tsx')).toMatch(/priority\s+quality=\{90\}/)
  })
})
