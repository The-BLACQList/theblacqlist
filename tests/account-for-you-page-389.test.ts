// =============================================================================
// Ticket 389 (My Account round 2): the rest of the For You page and its order.
//   * the light greeting: Good Morning / Afternoon / Evening in the member's zone
//   * up to three chips: what changed for an active member, how to start for a new one
//   * Pick Up Where You Left Off: looked at, not saved, not their own, newest first
//   * Because You Looked at {X}: same category, home city first, nothing twice, two or more
//   * This Week Near You as a row: the event's day, Your Place, a quiet line
//   * the tiles carry the numbers; one dark Claim Your Page tile
//   * the order, Notifications only with FEATURE_HABITS, owners never get it
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/account/forYouReads', () => ({
  interestsKey: (i: string[]) => i.join(','),
  picksFor: vi.fn(),
  placesFor: vi.fn(),
  weekFor: vi.fn(),
  lookedFor: vi.fn(),
}))
vi.mock('@/lib/account/memberReads', () => ({ memberSavedIds: vi.fn(), memberHome: vi.fn(), memberTimezone: vi.fn() }))
vi.mock('next/image', () => ({
  default: (props: { src: string; alt: string }) => createElement('img', { src: props.src, alt: props.alt }),
}))
vi.mock('@/components/ui/save-icon-button', () => ({
  SaveIconButton: (props: { listingName: string }) =>
    createElement('button', { 'data-marker': 'save', 'aria-label': `Save ${props.listingName}` }),
}))
vi.mock('@/components/home/CardCarousel', () => ({
  CardCarousel: (props: { ariaLabel: string; children: unknown }) =>
    createElement('div', { 'data-marker': 'row', 'aria-label': props.ariaLabel }, props.children as never),
}))

import { AccountTiles } from '@/components/account/forYou/AccountTiles'
import { GreetingChipList } from '@/components/account/forYou/ForYouGreeting'
import { LookedAtRows } from '@/components/account/forYou/LookedAtRows'
import { WeekRow } from '@/components/account/forYou/WeekRow'
import { composeGreetingChips, dayOf, greetingDate, greetingLine, partOfDay, type GreetingChipInput } from '@/lib/account/greeting'
import { composeBecause, composeViewed, LOOKED_ROW, type LookedPlace } from '@/lib/account/lookedAt'
import { accountTiles, type TileInput } from '@/lib/account/tiles'
import type { WeekCard, YourWeek } from '@/lib/account/yourWeek'

const NY = 'America/New_York'
const LA = 'America/Los_Angeles'

describe('the greeting', () => {
  it('says the part of the day in the member’s zone', () => {
    const at = new Date('2026-12-17T14:30:00Z') // 9:30 AM New York, 6:30 AM Los Angeles
    expect(partOfDay(at, NY)).toBe('Morning')
    expect(partOfDay(new Date('2026-12-17T18:00:00Z'), NY)).toBe('Afternoon') // 1 PM
    expect(partOfDay(new Date('2026-12-17T23:00:00Z'), NY)).toBe('Evening') // 6 PM
    expect(partOfDay(new Date('2026-12-18T00:30:00Z'), LA)).toBe('Afternoon') // 4:30 PM Dec 17
    expect(partOfDay(new Date('2026-12-18T01:30:00Z'), LA)).toBe('Evening') // 5:30 PM Dec 17
  })

  it('names them when it can, and never guesses', () => {
    const at = new Date('2026-12-17T14:30:00Z')
    expect(greetingLine('Ana', at, NY)).toBe('Good Morning, Ana.')
    expect(greetingLine(null, at, NY)).toBe('Good Morning.')
    expect(greetingDate(at, NY)).toBe('Thursday, December 17')
    expect(greetingDate(new Date('2026-12-17T03:00:00Z'), LA)).toBe('Wednesday, December 16')
  })
})

describe('the greeting chips', () => {
  const base: GreetingChipInput = { updated: 0, picks: 5, saved: 0, interests: 0, tuneUntil: 3, event: null }

  it('shows a new member how to start', () => {
    expect(composeGreetingChips(base).map((c) => c.label)).toEqual([
      '5 Picks for You This Week',
      'Tell Us What You Like',
      'Save Your First Place',
    ])
  })

  it('shows an active member what changed, strongest first, three at most', () => {
    const chips = composeGreetingChips({
      ...base,
      updated: 3,
      saved: 8,
      interests: 1,
      event: { title: 'Holiday Market', weekday: 'Sat', href: '/atlanta/event/holiday-market' },
    })
    expect(chips.map((c) => c.label)).toEqual(['3 Updates From Your Places', '5 New Picks This Week', 'Sat: Holiday Market'])
    expect(chips.map((c) => c.href)).toEqual(['#your-places', '#picks', '/atlanta/event/holiday-market'])
  })

  it('counts in the singular, and leaves out what is not there', () => {
    const chips = composeGreetingChips({ ...base, updated: 1, picks: 1, saved: 2, interests: 3 })
    expect(chips.map((c) => c.label)).toEqual(['1 Update From Your Places', '1 New Pick This Week'])
    expect(composeGreetingChips({ ...base, picks: 0, saved: 4, interests: 5 })).toEqual([])
  })
})

const looked = (id: string, over: Partial<LookedPlace> = {}): LookedPlace => ({
  listingId: id,
  name: `Place ${id}`,
  href: `/atlanta/business/${id}`,
  imageSrc: null,
  categoryId: 'beauty',
  categoryName: 'Beauty & Grooming',
  cityId: 'atl',
  cityName: 'Atlanta',
  ownerUserId: null,
  ...over,
})

describe('Pick Up Where You Left Off', () => {
  it('keeps the newest first and leaves out saved, their own, gone and repeats', () => {
    const out = composeViewed(
      ['a', 'b', 'a', 'c', 'gone', 'd'],
      [looked('d'), looked('c', { ownerUserId: 'me' }), looked('b'), looked('a')],
      { userId: 'me', savedIds: new Set(['b']) }
    )
    expect(out.map((p) => p.listingId)).toEqual(['a', 'd'])
  })

  it('holds a row at most', () => {
    const ids = Array.from({ length: LOOKED_ROW + 3 }, (_, i) => `p${i}`)
    expect(composeViewed(ids, ids.map((i) => looked(i)), { userId: 'me', savedIds: new Set() })).toHaveLength(LOOKED_ROW)
  })
})

describe('Because You Looked at', () => {
  const opts = { userId: 'me', homeCityId: 'atl', exclude: new Set(['seen', 'saved', 'picked']) }

  it('names the place, home city first, nothing twice on the page', () => {
    const out = composeBecause(
      looked('anchor', { name: 'Crown Studio' }),
      [
        looked('far', { cityId: 'chi' }),
        looked('anchor'),
        looked('seen'),
        looked('picked'),
        looked('mine', { ownerUserId: 'me' }),
        looked('near1'),
        looked('near2'),
      ],
      opts
    )
    expect(out?.anchor).toBe('Crown Studio')
    expect(out?.places.map((p) => p.listingId)).toEqual(['near1', 'near2', 'far'])
  })

  it('shows nothing with fewer than two, or no category to go on', () => {
    expect(composeBecause(looked('anchor'), [looked('one')], opts)).toBeNull()
    expect(composeBecause(looked('anchor', { categoryId: null }), [looked('x'), looked('y')], opts)).toBeNull()
    expect(composeBecause(undefined, [looked('x'), looked('y')], opts)).toBeNull()
  })

  it('renders both rows with Save beside each link, never inside', () => {
    const html = renderToStaticMarkup(
      createElement(LookedAtRows, {
        looked: { viewed: [looked('a')], because: { anchor: 'Crown Studio', places: [looked('x'), looked('y')] } },
      })
    )
    expect(html).toContain('Pick Up Where You Left Off')
    expect(html).toContain('Because You Looked at Crown Studio')
    expect(html).toContain('aria-label="Save Place a"')
    expect(html).not.toMatch(/<a [^>]*>(?:(?!<\/a>).)*data-marker="save"/)
  })

  it('shows nothing at all when there is nothing to pick up', () => {
    expect(renderToStaticMarkup(createElement(LookedAtRows, { looked: { viewed: [], because: null } }))).toBe(
      '<div class="flex flex-col gap-12 empty:hidden"></div>'
    )
  })
})

const weekCard = (over: Partial<WeekCard>): WeekCard => ({
  key: 'event:1',
  kind: 'event',
  title: 'Holiday Market',
  byline: 'Sat, Dec 19, 7:00 PM',
  href: '/atlanta/event/holiday-market',
  imageSrc: null,
  listingId: 'host',
  listingName: 'Crown Studio',
  categoryId: null,
  categoryName: null,
  sortAt: Date.parse('2026-12-20T00:00:00Z'), // Sat 7 PM in New York
  ...over,
})

const week = (over: Partial<YourWeek> = {}): YourWeek => ({
  city: { id: 'atl', name: 'Atlanta', slug: 'atlanta' },
  hasPlace: true,
  window: { from: '', until: '', label: 'Thu, Dec 17 to Sun, Dec 20', isoWeek: '2026-W51' },
  hero: null,
  more: [],
  rung: 'city',
  ...over,
})

describe('This Week Near You as a row', () => {
  it('shows the event’s day, the place, and Your Place for a saved one', () => {
    const html = renderToStaticMarkup(
      createElement(WeekRow, {
        week: week({ hero: weekCard({}), more: [weekCard({ key: 'post:2', kind: 'post', title: 'Open Late', byline: 'Shea Butter Co', listingId: 'other' })] }),
        savedIds: new Set(['host']),
        timezone: NY,
        offerEdit: false,
      })
    )
    expect(dayOf(Date.parse('2026-12-20T00:00:00Z'), NY)).toBe('Sat, Dec 19')
    expect(html).toContain('Sat, Dec 19')
    expect(html).toContain('Crown Studio')
    expect((html.match(/Your Place</g) ?? []).length).toBe(1)
    expect(html).toContain('Happening Now')
    expect(html).toContain('Atlanta · Thu, Dec 17 to Sun, Dec 20')
  })

  it('says a quiet week in one line', () => {
    const html = renderToStaticMarkup(createElement(WeekRow, { week: week(), savedIds: new Set<string>(), timezone: NY, offerEdit: false }))
    expect(html).toContain('A quiet week in Atlanta so far.')
  })
})

describe('Your Account tiles', () => {
  const base: TileInput = {
    savedCount: 12,
    reviewsCount: 0,
    collectiveSoon: false,
    receipts: { count: 4, pending: 2, totalCents: 8450 },
    claim: null,
  }

  it('carry the numbers that sat in the stats strip', () => {
    const tiles = accountTiles(base)
    const by = Object.fromEntries(tiles.map((t) => [t.title, t]))
    expect(by['All Saved']?.meta).toBe('12 places')
    expect(by['My Reviews']?.meta).toBe('Write your first')
    expect(by['My Receipts']).toMatchObject({ meta: '2 pending', strong: true })
    expect(by['The Collective']?.meta).toBe('$85 spent')
    expect(by['My Claims']).toBeUndefined()
  })

  it('say Opening soon while The Collective is closed, and show a claim when there is one', () => {
    const tiles = accountTiles({ ...base, collectiveSoon: true, claim: { pending: true, status: 'pending' } })
    const by = Object.fromEntries(tiles.map((t) => [t.title, t]))
    expect(by['My Receipts']).toMatchObject({ meta: 'Opening soon', strong: false })
    expect(by['The Collective']?.meta).toBe('Opening soon')
    expect(by['My Claims']).toMatchObject({ meta: '1 pending', strong: true })
  })

  it('end with the one dark Claim Your Page tile', () => {
    const html = renderToStaticMarkup(createElement(AccountTiles, { tiles: accountTiles(base) }))
    expect(html).toContain('Your Account')
    expect(html).toContain('href="/claim"')
    expect(html).toContain('Claim Your Page')
    expect(html.indexOf('Claim Your Page')).toBeGreaterThan(html.indexOf('The Collective'))
  })

  it('the chips render as links', () => {
    const html = renderToStaticMarkup(
      createElement(GreetingChipList, { chips: [{ key: 'picks', label: '5 Picks for You This Week', href: '#picks' }] })
    )
    expect(html).toContain('href="#picks"')
    expect(html).toContain('5 Picks for You This Week')
  })
})

describe('the For You page order', () => {
  const read = (p: string) => readFileSync(path.join(process.cwd(), p), 'utf8')
  const home = read('components/account/forYou/ForYouHome.tsx')
  const page = read('app/account/(overview)/page.tsx')

  it('runs greeting, picks, tune, your places, pick up + because, week, tiles, footer', () => {
    const names = [
      '<ForYouGreeting',
      '<PicksIsland',
      '<TuneChips',
      '<YourPlacesIsland',
      '<LookedAtIsland',
      '<WeekRowIsland',
      '<AccountTiles',
      'Sign Out',
    ]
    const at = names.map((n) => home.indexOf(n))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })

  it('gives every chip a place to land', () => {
    for (const id of ['picks', 'tune-picks', 'your-places']) expect(home).toContain(`id="${id}"`)
  })

  it('links Notifications only while the habit features are on', () => {
    expect(home).toMatch(/habitsOn && \(\s*<Link\s+href="\/account\/notifications"/)
  })

  it('is for members with the flag on; owners and the flag-off page are unchanged', () => {
    expect(page).toContain("const forYou = memberHome && isFeatureEnabled('accountForYou')")
    expect(page.indexOf('if (forYou) {')).toBeLessThan(page.indexOf('if (memberHome) {'))
    expect(page.slice(page.indexOf('if (forYou) {'), page.indexOf('if (memberHome) {'))).toContain('<ForYouHome')
  })
})
