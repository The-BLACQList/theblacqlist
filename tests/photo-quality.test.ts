// =============================================================================
// Ticket 311: photo, logo and video quality checks and tips
// =============================================================================
// Founder pick (2026-12-03): warn, still allow; only refuse truly tiny images.
// The rules live in lib/media/photoQuality.ts; the upload route's backstop is
// pinned in tests/upload-route.test.ts.
// =============================================================================

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  COVER_MIN_EDGE,
  GALLERY_GOOD_EDGE,
  GALLERY_MIN_EDGE,
  GALLERY_SHARP_EDGE,
  LOGO_GOOD_EDGE,
  LOGO_MIN_EDGE,
  PHOTO_TIPS,
  isNotSquare,
  photoQuality,
  tooSmallTip,
  videoQuality,
} from '@/lib/media/photoQuality'
import { ownerHelp } from '@/lib/ai/cue/owner/help'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('photoQuality: gallery, by the long side', () => {
  it('uses the agreed thresholds', () => {
    expect([GALLERY_SHARP_EDGE, GALLERY_GOOD_EDGE, GALLERY_MIN_EDGE]).toEqual([1920, 1200, 600])
  })

  it('rates sharp, good, soft and too small', () => {
    expect(photoQuality(1920, 1080, 'gallery').level).toBe('sharp')
    expect(photoQuality(1080, 1920, 'gallery').level).toBe('sharp')
    expect(photoQuality(1919, 1000, 'gallery').level).toBe('good')
    expect(photoQuality(1200, 800, 'gallery').level).toBe('good')
    expect(photoQuality(1199, 800, 'gallery').level).toBe('soft')
    expect(photoQuality(600, 400, 'gallery').level).toBe('soft')
    expect(photoQuality(599, 400, 'gallery').level).toBe('too_small')
  })

  it('says May Look Blurry with a tip for a soft photo', () => {
    const q = photoQuality(1000, 750, 'gallery')
    expect(q.label).toBe('May Look Blurry')
    expect(q.tip).toContain('1000 × 750')
    expect(q.tip).toContain('1920')
  })

  it('gives no tip for a sharp photo and never a notSquare flag', () => {
    const q = photoQuality(2400, 1600, 'gallery')
    expect(q.tip).toBeNull()
    expect(q).not.toHaveProperty('notSquare')
  })
})

describe('photoQuality: logo, by the short side', () => {
  it('uses the agreed thresholds', () => {
    expect([LOGO_GOOD_EDGE, LOGO_MIN_EDGE]).toEqual([400, 150])
  })

  it('rates good, soft and too small', () => {
    expect(photoQuality(800, 800, 'logo').level).toBe('good')
    expect(photoQuality(400, 400, 'logo').level).toBe('good')
    expect(photoQuality(1000, 399, 'logo').level).toBe('soft')
    expect(photoQuality(150, 150, 'logo').level).toBe('soft')
    expect(photoQuality(149, 600, 'logo').level).toBe('too_small')
  })

  it('flags a logo more than 10% off square', () => {
    expect(photoQuality(800, 800, 'logo').notSquare).toBe(false)
    expect(photoQuality(880, 800, 'logo').notSquare).toBe(false)
    expect(photoQuality(900, 800, 'logo').notSquare).toBe(true)
    expect(photoQuality(800, 1000, 'logo').notSquare).toBe(true)
    expect(isNotSquare(0, 10)).toBe(false)
  })
})

describe('tooSmallTip: the refusal the browser and the upload route share', () => {
  it('refuses only the truly tiny, per role', () => {
    expect(tooSmallTip('gallery', 599, 300)).toMatch(/^This photo is only 599 × 300 pixels\./)
    expect(tooSmallTip('gallery', 600, 300)).toBeNull()
    expect(tooSmallTip('logo', 1000, 149)).toMatch(/^This logo is only/)
    expect(tooSmallTip('logo', 150, 150)).toBeNull()
    expect(COVER_MIN_EDGE).toBe(600)
    expect(tooSmallTip('cover', 599, 299)).toMatch(/^This banner is only/)
    expect(tooSmallTip('cover', 600, 300)).toBeNull()
  })
})

describe('videoQuality', () => {
  it('is quiet for landscape 720p and up', () => {
    expect(videoQuality(1920, 1080)).toEqual([])
    expect(videoQuality(1280, 720)).toEqual([])
  })

  it('warns, never refuses, for a small or vertical video', () => {
    expect(videoQuality(854, 480).map((n) => n.label)).toEqual(['May Look Blurry'])
    expect(videoQuality(1080, 1920).map((n) => n.label)).toEqual(['Landscape Videos Fill Your Page Best'])
    expect(videoQuality(480, 854).map((n) => n.id)).toEqual(['blurry', 'vertical'])
  })
})

describe('Photo Tips and owner help', () => {
  it('lists the agreed tips', () => {
    const text = PHOTO_TIPS.map((t) => t.text).join(' ')
    expect(text).toContain('2400 × 1200')
    expect(text).toContain('middle')
    expect(text).toContain('1920 pixels wide or larger')
    expect(text).toContain('800 × 800 PNG')
    expect(text).toMatch(/daylight/i)
    expect(text).toContain('No heavy filters')
    expect(text).toContain('Real photos of what you sell')
  })

  it('the owner help gives the same numbers, without naming the helper', () => {
    const text = ownerHelp('photos', new Set()) ?? ''
    for (const tip of PHOTO_TIPS) expect(text).toContain(tip.text)
    expect(text).toContain('30 to 90 seconds')
    expect(text).not.toMatch(/\bCue\b/)
    expect(text).not.toMatch(/drafts/i)
  })
})

describe('wiring', () => {
  it('the gallery upload checks size first, offers only stored types and shows the tips', () => {
    const grid = read('components/dashboard/MediaGrid.tsx')
    expect(grid).toContain("photoQuality(size.width, size.height, 'gallery')")
    expect(grid).toContain('JPEG, PNG or WebP · best 1920px wide or larger')
    expect(grid).toContain('accept="image/jpeg,image/png,image/webp"')
    expect(grid).not.toContain('image/gif')
    expect(grid).toContain('Photo Tips')
    expect(grid).toContain('Photos Used')
    expect(grid).toContain('<QualityWarning')
  })

  it('the warning offers Upload Anyway and Choose Another with Find a Creative', () => {
    const warning = read('components/dashboard/QualityWarning.tsx')
    expect(warning).toContain('Upload Anyway')
    expect(warning).toContain('Choose Another')
    expect(warning).toContain('<FindACreative')
  })

  it('the logo checks size and shape; the video checks its frame', () => {
    const logo = read('components/dashboard/LogoPanel.tsx')
    expect(logo).toContain("photoQuality(size.width, size.height, 'logo')")
    expect(logo).toContain('A square image looks best.')
    const video = read('components/dashboard/VideoUploadField.tsx')
    expect(video).toContain('readVideoInfo(file)')
    expect(read('components/dashboard/VideoSection.tsx')).toContain(
      'Landscape, 1080p, 30 to 90 seconds, steady camera, good light.'
    )
  })

  it('chapters logos keep their shape', () => {
    const css = read('components/entity-page/chapters/chapters.css')
    expect(css).toMatch(/\.cnav-id img \{[^}]*object-fit: contain;/)
    expect(css).toMatch(/\.s-id img \{[^}]*object-fit: contain;/)
  })
})
