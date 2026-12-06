// =============================================================================
// Ticket 325: Choose Your Look (Starter and up)
// =============================================================================
// Which look a page shows (resolveLook: the saved pick on Starter and up, the
// category's suggestion otherwise, never an error), the plan gate, the hero's
// second button and numbers per look, and that the three sample pages keep
// the hero they were designed with.
// =============================================================================

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { canAccess } from '@/lib/stripe/features'
import { PAGE_LOOKS, family, FAMILIES, LOOK_NAMES } from '@/lib/entity-page/category-sections'
import { canChooseLook, isPageLook, resolveLook } from '@/lib/entity-page/look'
import {
  heroSecondary,
  LookHero,
  seeLabel,
} from '@/components/entity-page/chapters/heroes/LookHero'
import { liveHeroNumbers } from '@/components/entity-page/chapters/heroes/SplitHero'
import { buildChapterData, type ChapterDef } from '@/components/entity-page/chapters/model'
import { liveStorefrontPreset } from '@/components/entity-page/chapters/live'
import {
  CREATIVE_PRESET,
  PROFESSIONAL_PRESET,
  STOREFRONT_PRESET,
} from '@/components/entity-page/chapters/presets'
import { StorefrontChapters } from '@/components/entity-page/chapters/StorefrontChapters'
import { ProfessionalChapters } from '@/components/entity-page/chapters/ProfessionalChapters'
import { CreativeChapters } from '@/components/entity-page/chapters/CreativeChapters'
import { buildExampleEntity } from '@/lib/example/fixtures'
import { BANNER_PREVIEWS } from '@/lib/media/banner'

const NOW = new Date('2026-12-06T15:00:00Z')
const ROOT = path.resolve(__dirname, '..')
const read = (f: string) => readFileSync(path.join(ROOT, f), 'utf8')

const FOOD = family('food')
const PROS = family('professionals')

describe('the plan gate', () => {
  it('lets Starter, Growth and Premium choose a look, not Free', () => {
    expect(canAccess('starter', 'choose_page_look')).toBe(true)
    expect(canAccess('growth', 'choose_page_look')).toBe(true)
    expect(canAccess('premium', 'choose_page_look')).toBe(true)
    expect(canAccess('free', 'choose_page_look')).toBe(false)
    expect(canChooseLook(null)).toBe(false)
    expect(canChooseLook(undefined)).toBe(false)
    expect(canChooseLook('starter')).toBe(true)
  })
})

describe('isPageLook', () => {
  it('knows the three looks and nothing else', () => {
    expect(PAGE_LOOKS).toEqual(['cover', 'split', 'photo'])
    for (const l of PAGE_LOOKS) expect(isPageLook(l)).toBe(true)
    for (const v of ['Cover', 'grid', '', null, undefined, 3, ['cover']])
      expect(isPageLook(v)).toBe(false)
  })

  it('names them Big Cover, Side by Side and Photo First (founder pick 1A)', () => {
    expect(PAGE_LOOKS.map((l) => LOOK_NAMES[l])).toEqual([
      'Big Cover',
      'Side by Side',
      'Photo First',
    ])
  })
})

describe('resolveLook', () => {
  it('shows the saved look on Starter and up', () => {
    for (const tier of ['starter', 'growth', 'premium'])
      expect(resolveLook({ pageLook: 'photo', tier, family: FOOD })).toBe('photo')
  })

  it('ignores the saved look below Starter, so it comes back after an upgrade', () => {
    expect(resolveLook({ pageLook: 'photo', tier: 'free', family: FOOD })).toBe(FOOD.look)
    expect(resolveLook({ pageLook: 'photo', tier: null, family: PROS })).toBe(PROS.look)
  })

  it('shows the suggested look when nothing is saved or the column is missing', () => {
    expect(resolveLook({ pageLook: null, tier: 'premium', family: FOOD })).toBe('cover')
    expect(resolveLook({ pageLook: undefined, tier: 'premium', family: PROS })).toBe('split')
  })

  it('never breaks on a value it does not know', () => {
    expect(resolveLook({ pageLook: 'grid', tier: 'premium', family: FOOD })).toBe('cover')
    expect(resolveLook({ pageLook: 42, tier: 'premium', family: FOOD })).toBe('cover')
  })

  it('every family suggests one of the three looks; Beauty suggests Photo First', () => {
    for (const f of FAMILIES) expect(PAGE_LOOKS).toContain(f.look)
    expect(family('beauty').look).toBe('photo')
  })
})

describe('the hero’s second button', () => {
  const chapters: ChapterDef[] = [
    { id: 'welcome', nav: 'Welcome', title: 'Welcome' },
    { id: 'menu', nav: 'Services', title: 'Services and Prices' },
    {
      id: 'visit',
      nav: 'Service Area',
      title: 'Service Area',
      jump: 'See the Service Area',
    },
    { id: 'gallery', nav: 'Work', title: 'The Work' },
  ]

  it('Big Cover jumps to Visit, in the Visit chapter’s own words', () => {
    expect(heroSecondary('cover', chapters)).toEqual({
      href: '#visit',
      label: 'See the Service Area',
    })
  })

  it('Side by Side jumps to the services, Photo First to the work', () => {
    expect(heroSecondary('split', chapters)).toEqual({
      href: '#menu',
      label: 'See Services and Prices',
    })
    expect(heroSecondary('photo', chapters)).toEqual({ href: '#gallery', label: 'See the Work' })
  })

  it('falls back to Visit, then to nothing', () => {
    const noMiddle = chapters.filter((c) => c.id === 'welcome' || c.id === 'visit')
    expect(heroSecondary('photo', noMiddle)?.href).toBe('#visit')
    expect(heroSecondary('split', noMiddle)?.href).toBe('#visit')
    expect(heroSecondary('cover', chapters.slice(0, 1))).toBeNull()
  })

  it('says "See the Gallery", never "See Gallery"', () => {
    expect(seeLabel('Gallery')).toBe('See the Gallery')
    expect(seeLabel('The Menu')).toBe('See the Menu')
    expect(seeLabel('Packages')).toBe('See Packages')
  })
})

describe('Side by Side numbers on a real page', () => {
  it('counts menu items in the family’s words, places and the founding year', () => {
    const e = buildExampleEntity('storefront', NOW)
    const preset = liveStorefrontPreset(e)
    const data = buildChapterData(e, preset, NOW)
    const { nums, founded } = liveHeroNumbers(data)
    const items = data.menu.reduce((n, g) => n + g.items.length, 0)
    expect(items).toBeGreaterThan(0)
    const nav = data.chapters.find((c) => c.id === 'menu')?.nav
    expect(nums[0]).toEqual({
      value: items,
      label: nav === 'Menu' ? 'Menu Items' : nav === 'Products' ? 'Products' : 'Services',
    })
    expect(founded).toBe(data.founded)
  })

  it('shows nothing it does not have', () => {
    const e = buildExampleEntity('storefront', NOW)
    const data = buildChapterData(e, liveStorefrontPreset(e), NOW)
    const bare = { ...data, menu: [], address: [], locations: [], founded: null }
    expect(liveHeroNumbers(bare)).toEqual({ founded: null, nums: [] })
  })
})

describe('the sample pages keep their own hero', () => {
  const html = (variant: 'storefront' | 'professional' | 'creative') => {
    const e = buildExampleEntity(variant, NOW)
    if (variant === 'storefront') {
      const data = buildChapterData(e, STOREFRONT_PRESET, NOW)
      return renderToStaticMarkup(
        createElement(StorefrontChapters, { data, preset: STOREFRONT_PRESET })
      )
    }
    if (variant === 'professional') {
      const data = buildChapterData(e, PROFESSIONAL_PRESET, NOW)
      return renderToStaticMarkup(
        createElement(ProfessionalChapters, { data, preset: PROFESSIONAL_PRESET })
      )
    }
    const data = buildChapterData(e, CREATIVE_PRESET, NOW)
    return renderToStaticMarkup(createElement(CreativeChapters, { data, preset: CREATIVE_PRESET }))
  }

  it('Storefront is Big Cover with Hours and Directions and Save', () => {
    const h = html('storefront')
    expect(h).toContain('class="s-hero" id="top" data-hero="true" data-look="cover"')
    expect(h).toMatch(/href="#visit"[^>]*>Hours and Directions</)
  })

  it('Professional is Side by Side with its own numbers strip', () => {
    const h = html('professional')
    expect(h).toContain('class="p-hero" id="top" data-hero="true" data-look="split"')
    expect(h).toMatch(/href="#services"[^>]*>See Services and Prices</)
    expect(h).toContain('aria-label="The Firm in Numbers"')
  })

  it('Creative is Photo First with its caption and See the Work', () => {
    const h = html('creative')
    expect(h).toContain('class="c-hero" id="top" data-hero="true" data-look="photo"')
    expect(h).toContain(`<p class="c-cap" aria-hidden="true">${CREATIVE_PRESET.coverAlt}</p>`)
    expect(h).toMatch(/href="#work"[^>]*>See the Work</)
  })

  it('renders any look inside any sample', () => {
    const e = buildExampleEntity('storefront', NOW)
    const data = buildChapterData(e, STOREFRONT_PRESET, NOW)
    for (const look of PAGE_LOOKS) {
      const h = renderToStaticMarkup(
        createElement(LookHero, { look, data, coverAlt: STOREFRONT_PRESET.coverAlt })
      )
      expect(h).toContain(`data-look="${look}"`)
      expect(h.match(/<h1/g)).toHaveLength(1)
    }
  })
})

describe('where the look is chosen and shown', () => {
  it('the listing page reads the look fail-soft and resolves it with the plan', () => {
    const route = read('app/[citySlug]/[entityType]/[listingSlug]/page.tsx')
    expect(route).toMatch(/loadPageLook\(supabase, entity\.id\)/)
    expect(route).toMatch(/resolveLook\(\{/)
    expect(route).toMatch(/isOwner && isPageLook\(lookParam\)/)
    const loader = read('lib/entity-page/page-look.ts')
    expect(loader).toMatch(/if \(error \|\| !data\) return null/)
  })

  it('saving checks the owner and the plan', () => {
    const action = read('lib/actions/dashboard/setPageLook.ts')
    expect(action).toMatch(/\.eq\('owner_user_id', owner\.user\.id\)/)
    expect(action).toMatch(/canChooseLook\(listing\.tier\)/)
    expect(action).toMatch(/isPageLook\(input\?\.look\)/)
  })

  it('the banner previews show one frame per look', () => {
    const labels = BANNER_PREVIEWS.map((p) => p.label)
    for (const name of Object.values(LOOK_NAMES))
      expect(labels.some((l) => l.startsWith(name))).toBe(true)
  })

  it('the For Business sample cards name their look', () => {
    const page = read('app/(public)/for-business/page.tsx')
    expect(page).toContain("look: 'cover'")
    expect(page).toContain("look: 'split'")
    expect(page).toContain("look: 'photo'")
    expect(page).toMatch(/\{LOOK_NAMES\[sample\.look\]\} Look/)
  })
})
