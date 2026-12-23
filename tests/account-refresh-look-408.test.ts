// =============================================================================
// Ticket 408 (My Account round 3): the flag and the shared look.
//   * FEATURE_ACCOUNT_REFRESH takes the default: on in Preview, off in Production
//   * ProgressBar (DR-010): ink on an outlined track, value in words, announced
//   * TypeLedFind (DR-011): reason as headline, the name once, no image, no scrim
//   * SectionHeading: a real h2, and its link's name carries the section (A4, A5)
//   * photoAlt (A3) and actionName (A5)
//   * guard: nothing under 12px, no 6px / 3px radius, no pure black, no gold
//     on light, in components/account/refresh
// =============================================================================

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { actionName, FOCUS_RING, photoAlt, TARGET } from '@/components/account/refresh/look'
import { ProgressBar, progressWords } from '@/components/account/refresh/ProgressBar'
import { Scrim } from '@/components/account/refresh/Scrim'
import { SectionHeading } from '@/components/account/refresh/SectionHeading'
import { TypeLedFind } from '@/components/account/refresh/TypeLedFind'

const DIR = path.join(process.cwd(), 'components/account/refresh')

describe('FEATURE_ACCOUNT_REFRESH', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('is on in a bare Preview and off in a bare Production', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.resetModules()
    expect((await import('@/lib/env')).isFeatureEnabled('accountRefresh')).toBe(true)
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.resetModules()
    expect((await import('@/lib/env')).isFeatureEnabled('accountRefresh')).toBe(false)
  })

  it('turns on in Production only when set', async () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.stubEnv('FEATURE_ACCOUNT_REFRESH', 'true')
    vi.resetModules()
    expect((await import('@/lib/env')).isFeatureEnabled('accountRefresh')).toBe(true)
  })

  it('keeps the look preview page out of Production', async () => {
    vi.stubEnv('VERCEL_ENV', 'production')
    vi.resetModules()
    const Page = (await import('@/app/account/look-preview/page')).default
    expect(() => Page()).toThrow()
    vi.stubEnv('VERCEL_ENV', 'preview')
    vi.resetModules()
    const PreviewPage = (await import('@/app/account/look-preview/page')).default
    expect(renderToStaticMarkup(PreviewPage())).toContain('data-testid="look-preview"')
  })
})

describe('ProgressBar (DR-010)', () => {
  const html = (done: number, total: number) =>
    renderToStaticMarkup(createElement(ProgressBar, { done, total, label: 'Your Page' }))

  it('says the value in words, on screen and to screen readers', () => {
    const out = html(5, 8)
    expect(progressWords(5, 8)).toBe('5 of 8 Done')
    expect(out).toContain('Your Page · 5 of 8 Done')
    expect(out).toContain('role="progressbar"')
    expect(out).toContain('aria-valuetext="5 of 8 Done"')
    expect(out).toContain('aria-valuenow="5"')
    expect(out).toContain('aria-valuemax="8"')
    expect(out).toContain('width:63%')
  })

  it('is ink on an outlined grey track, never gold', () => {
    const out = html(5, 8)
    expect(out).toContain('bg-[#DDDCE2]')
    expect(out).toContain('shadow-[inset_0_0_0_1px_#8A8890]')
    expect(out).toContain('bg-ground')
    expect(out).not.toMatch(/gold|amber/)
  })

  it('keeps the value inside the bar', () => {
    expect(html(12, 8)).toContain('aria-valuetext="8 of 8 Done"')
    expect(html(-2, 8)).toContain('aria-valuetext="0 of 8 Done"')
    expect(html(0, 0)).toContain('aria-valuetext="0 of 1 Done"')
  })
})

describe('TypeLedFind (DR-011)', () => {
  const out = renderToStaticMarkup(
    createElement(TypeLedFind, {
      eyebrow: 'Found for You',
      reason: 'Because you saved Ember Room, and you like Food & Dining.',
      name: 'Sable & Steam',
      href: '/atlanta/b/sable',
      fact: 'Open 7 AM to 3 PM',
    }),
  )

  it('leads with the reason and names the place once', () => {
    expect(out.indexOf('Because you saved')).toBeLessThan(out.indexOf('Sable &amp; Steam'))
    expect(out.split('Sable &amp; Steam')).toHaveLength(2)
    expect(out).toContain('href="/atlanta/b/sable"')
    expect(out).toContain('Open 7 AM to 3 PM')
    expect(out).toMatch(/<a[^>]*class="[^"]*min-h-11/)
  })

  it('has no image, no scrim and no overlay', () => {
    expect(out).not.toContain('<img')
    expect(out).not.toContain('rgba(8,8,10')
    expect(out).not.toContain('absolute')
  })
})

describe('SectionHeading (A4, A5)', () => {
  it('is a real h2, and its link names the section', () => {
    const out = renderToStaticMarkup(
      createElement(SectionHeading, {
        id: 'more-finds',
        title: 'More Finds',
        sub: 'New on Thursdays. Next on Dec 24.',
        action: { href: '/account/recommended', label: 'See More' },
      }),
    )
    expect(out).toMatch(/<h2 id="more-finds"[^>]*>More Finds<\/h2>/)
    expect(out).toContain('aria-label="See More: More Finds"')
    expect(out).toContain('min-h-11')
  })
})

describe('Scrim (Y01)', () => {
  it('is decoration at .92 / .88 / clear by 80%', () => {
    const out = renderToStaticMarkup(createElement(Scrim))
    expect(out).toContain('aria-hidden="true"')
    expect(out).toContain('rgba(8,8,10,0.92)_0%')
    expect(out).toContain('rgba(8,8,10,0.88)_56%')
    expect(out).toContain('rgba(8,8,10,0)_80%')
  })

  it('sits under the words, not over them (474)', () => {
    expect(renderToStaticMarkup(createElement(Scrim))).toContain('-z-10')
  })
})

describe('photoAlt (A3) and actionName (A5)', () => {
  it('is empty when the place is already named beside the photo', () => {
    expect(photoAlt({ placeName: 'Kiln & Clay', caption: 'Mugs on the shelf', namedNearby: true })).toBe('')
  })
  it("uses the owner's caption, else Photo From {Place}", () => {
    expect(photoAlt({ placeName: 'Kiln & Clay', caption: ' Mugs on the shelf ', namedNearby: false })).toBe(
      'Mugs on the shelf',
    )
    expect(photoAlt({ placeName: 'Kiln & Clay', caption: '  ', namedNearby: false })).toBe('Photo From Kiln & Clay')
  })
  it('puts the item after the visible words', () => {
    expect(actionName('Mark Shipped', 'Lettering Print, 18×24')).toBe('Mark Shipped, Lettering Print, 18×24')
    expect(actionName('Continue', '')).toBe('Continue')
  })
  it('the focus ring is two-tone and targets are 44px', () => {
    expect(FOCUS_RING).toContain('outline-ground')
    expect(FOCUS_RING).toContain('ring-white')
    expect(TARGET).toContain('min-h-11')
    expect(TARGET).toContain('min-w-11')
  })
})

describe('round 3 look guard', () => {
  // Recursive, so the page blocks built on the look (409 on) are held to it too.
  const files = (readdirSync(DIR, { recursive: true }) as string[]).filter((f) => /\.(tsx?|ts)$/.test(f))
  const src = files.map((f) => [f, readFileSync(path.join(DIR, f), 'utf8')] as const)

  it.each(src)('%s has no text under 12px', (_f, text) => {
    expect(text).not.toMatch(/text-\[(?:[0-9]|1[01])(?:\.\d+)?px\]/)
    expect(text).not.toMatch(/text-\[0?\.\d+rem\]/)
  })

  it.each(src)('%s uses one radius family', (_f, text) => {
    expect(text).not.toMatch(/rounded-\[(?:3|6)px\]/)
  })

  it.each(src)('%s uses #08080A, not pure black, and no gold on light', (_f, text) => {
    expect(text).not.toMatch(/brand-black|bg-black|text-black/)
    expect(text).not.toMatch(/light-gold/)
  })
})
