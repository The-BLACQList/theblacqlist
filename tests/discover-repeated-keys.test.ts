// =============================================================================
// Discover with a repeated query key (ticket 328)
// =============================================================================
// Next.js hands a page `?location_type=a&location_type=b` as a string array.
// /discover, /discover/[citySlug] and /search all call string methods on these
// keys (`.split`, `.trim`), so a repeated key threw and the visitor got the
// error screen. Old links, hand-typed URLs and crawlers all produce them.
//
// firstSearchValues keeps the first value, the same as URLSearchParams.get.
// The second half is a source contract: each page runs it on every read of
// searchParams, because that is a property of the call site.
// =============================================================================

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, it, expect } from 'vitest'

import {
  firstSearchValues,
  parseDiscoverParams,
  parsePage,
  type DiscoverSearchParams,
} from '@/lib/listings/discover-params'

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8')

/** What Next.js passes for `?location_type=a&location_type=b&q=x&q=y&page=2&page=9`. */
const REPEATED = {
  location_type: ['storefront', 'online'],
  q: ['barber', 'braids'],
  page: ['2', '9'],
  level: ['maker,grower', 'supplier'],
  tab: 'creators',
} as unknown as DiscoverSearchParams

describe('firstSearchValues', () => {
  it('keeps the first value of a repeated key and leaves single values alone', () => {
    expect(firstSearchValues(REPEATED)).toEqual({
      location_type: 'storefront',
      q: 'barber',
      page: '2',
      level: 'maker,grower',
      tab: 'creators',
    })
  })

  it('keeps an absent key absent', () => {
    const out = firstSearchValues({ q: undefined } as DiscoverSearchParams)
    expect(out.q).toBeUndefined()
  })

  it('makes the parse safe: the raw array would throw on .split', () => {
    expect(() => (REPEATED.location_type as unknown as string).split(',')).toThrow()

    const params = firstSearchValues(REPEATED)
    const parsed = parseDiscoverParams(params, { withFacets: true, tabs: true })
    expect(parsed.location_type).toEqual(['storefront'])
    expect(parsed.level).toEqual(['maker', 'grower'])
    expect(parsed.q).toBe('barber')
    expect(parsePage(params.page)).toBe(2)
    expect(params.q?.trim()).toBe('barber')
  })
})

describe('every page normalises searchParams before reading it', () => {
  const PAGES: Array<[string, number]> = [
    // Once: the page hands the same values to everything under it (ticket 443).
    ['app/(public)/discover/(index)/page.tsx', 1],
    ['app/(public)/discover/[citySlug]/page.tsx', 2],
    ['app/(public)/search/page.tsx', 2],
  ]

  it.each(PAGES)('%s', (file, reads) => {
    const src = read(file)
    const normalised = src.match(/firstSearchValues\(await searchParams\)/g) ?? []
    expect(normalised).toHaveLength(reads)
    // No bare read left beside them.
    expect(src).not.toMatch(/=\s*await searchParams\b/)
  })
})
