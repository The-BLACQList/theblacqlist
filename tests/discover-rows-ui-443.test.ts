import { readFileSync } from 'node:fs'
import path from 'node:path'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

const jar = vi.hoisted(() => ({ all: [] as { name: string; value: string }[] }))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({
  cookies: async () => ({ getAll: () => jar.all, get: (n: string) => jar.all.find((c) => c.name === n) }),
}))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  usePathname: () => '/discover',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({}) }))

import HowRankingWorksPage from '@/app/(public)/how-ranking-works/page'
import { LoadingRows } from '@/components/discovery/rows/DiscoverRows'
import { DiscoverCard } from '@/components/entities/DiscoverCard'
import { decideRows, guessRowKinds } from '@/lib/discover/person'
import type { DiscoverRow } from '@/lib/discover/rows'
import type { DiscoveryEntity } from '@/types'

// Ticket 443: the rows above All Businesses.

const read = (file: string) => readFileSync(path.resolve(process.cwd(), file), 'utf8')
const rows = [{ kind: 'city' }] as unknown as DiscoverRow[]
const after = <T,>(ms: number, value: T) => new Promise<T>((r) => setTimeout(() => r(value), ms))

afterEach(() => {
  vi.unstubAllEnvs()
  jar.all = []
})

describe('decideRows', () => {
  it('gives the rows when they come in time', async () => {
    expect(await decideRows(Promise.resolve(), async () => rows, 50)).toBe(rows)
  })

  it('gives none when they are late and the list is ready', async () => {
    expect(await decideRows(Promise.resolve(), () => after(200, rows), 20)).toEqual([])
  })

  it('keeps waiting while the list is slower, since that costs nothing', async () => {
    expect(await decideRows(after(200, null), () => after(60, rows), 20)).toBe(rows)
  })

  it('gives none when the reads fail, or the list does', async () => {
    expect(await decideRows(Promise.resolve(), () => Promise.reject(new Error('down')), 50)).toEqual([])
    const failed = Promise.reject(new Error('list down'))
    expect(await decideRows(failed, () => after(200, rows), 20)).toEqual([])
  })
})

describe('guessRowKinds', () => {
  it('expects nothing without a sign-in or a city', async () => {
    expect(await guessRowKinds()).toEqual([])
  })
  it('expects the city rows for a visitor with a city, and a member’s rows for a member', async () => {
    jar.all = [{ name: 'bl_city', value: 'atlanta-ga' }]
    expect(await guessRowKinds()).toEqual(['city', 'new'])
    jar.all.push({ name: 'sb-abc-auth-token.0', value: 'x' })
    expect(await guessRowKinds()).toEqual(['forYou', 'moreLike', 'new'])
  })
})

describe('the loading rows', () => {
  it('draws nothing when no rows are expected', () => {
    expect(renderToStaticMarkup(createElement(LoadingRows, { kinds: [], signUp: false }))).toBe('')
  })
  it('keeps the third row off phones, and hides the shapes from screen readers', () => {
    const html = renderToStaticMarkup(createElement(LoadingRows, { kinds: ['forYou', 'moreLike', 'new'], signUp: false }))
    expect(html.match(/hidden lg:block/g)).toHaveLength(1)
    expect(html).toContain('id="all-businesses"')
    expect(html).not.toContain('More Like')
  })
})

describe('a card in a row', () => {
  const entity = {
    id: 'a1',
    entity_type: 'business',
    name: 'Cafe Zero',
    slug: 'cafe-zero',
    description: 'Coffee.',
    cover_image_path: 'covers/a1.jpg',
    trust_tier: 'claimed',
    is_featured: true,
    is_sponsored: true,
    sponsored_placement_id: 'p1',
    primary_level: 'maker',
    category: { name: 'Cafes', slug: 'cafes-coffee' },
    city: { name: 'Atlanta', slug: 'atlanta-ga', state_code: 'GA' },
  } as unknown as DiscoveryEntity
  const html = (row?: { reason?: string }) => renderToStaticMarkup(createElement(DiscoverCard, { entity, row }))

  it('has no cover, no paid or Featured mark, and is not the tour’s save button', () => {
    const card = html({ reason: 'You Like Food & Dining' })
    expect(card).toContain('You Like Food &amp; Dining')
    expect(card).not.toMatch(/Featured|Sponsored|covers%2F|covers\/|data-tour/)
    expect(card).toContain('Save Cafe Zero')
  })
  it('leaves the list’s card alone', () => {
    const card = html()
    expect(card).toContain('Featured')
    expect(card).toContain('data-tour="save-listing"')
  })
})

describe('How Ranking Works', () => {
  const text = () => renderToStaticMarkup(createElement(HowRankingWorksPage)).replace(/<[^>]+>/g, '')
  const note = 'Rows above All Businesses are chosen from your city, interests and saves. Nobody can pay to be in them.'

  it('explains the rows only with the switch on', () => {
    vi.stubEnv('FEATURE_DISCOVER_REFRESH', 'true')
    vi.stubEnv('FEATURE_DISCOVER_FOR_YOU', 'true')
    expect(text()).toContain(note)
    vi.stubEnv('FEATURE_DISCOVER_FOR_YOU', 'false')
    expect(text()).not.toContain('Rows above')
    expect(text()).toContain('Last updated 25 September 2026.')
  })
})

describe('the page', () => {
  const src = read('app/(public)/discover/(index)/page.tsx')
  it('reads the list without knowing who is looking', () => {
    const load = src.slice(src.indexOf('async function loadDiscover('), src.indexOf('type DiscoverData'))
    expect(load.length).toBeGreaterThan(500)
    expect(load).not.toMatch(/discoverForYouOn|discoverPerson|decideRows|interests|bl_city/)
  })
  it('shows rows only on Businesses and Creators (446), with nothing searched, filtered or paged', () => {
    expect(src).toContain("const withRows = tab !== 'events' && browsingAll(params)")
  })
})
