// =============================================================================
// Ticket 474 (founder 2026-12-23): "Find, Then Go" and "Short Text Cards".
//   * members: finds, interests, Pick Up, This Week, Plan Your Day, Your Month
//   * owners: the business half first, then the same half without This Week
//   * no photo: a short text card, the name once, the logo only when there is one
//   * the kit: no 15px, no 6px corners, no gold button on white
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/image', () => ({
  default: (props: { src: string; alt: string }) => createElement('img', { src: props.src, alt: props.alt }),
}))
vi.mock('@/components/ui/save-icon-button', () => ({
  SaveIconButton: (props: { listingName: string }) => createElement('button', { 'aria-label': `Save ${props.listingName}` }),
}))
vi.mock('@/components/account/ResumeCard', () => ({ BusinessDraftLink: () => null, ResumeCard: () => null }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import { WeekRow } from '@/components/account/forYou/WeekRow'
import { FoundForYou } from '@/components/account/refresh/member/FoundForYou'
import { MoreFinds } from '@/components/account/refresh/member/MoreFinds'
import { PickUpSquares } from '@/components/account/refresh/member/PickUpSquares'
import type { LookedPlace } from '@/lib/account/lookedAt'
import type { Pick } from '@/lib/account/picks'
import { sidePlan, whatAndWhere } from '@/lib/account/refresh/member'
import type { WeekCard, YourWeek } from '@/lib/account/yourWeek'
import type { ResolvedImage } from '@/types'

const read = (f: string) => readFileSync(path.join(process.cwd(), f), 'utf8')
const count = (html: string, text: string) => html.split(text).length - 1
/** What people read: no tags, so an aria-label does not count. */
const words = (html: string) => html.replace(/<[^>]+>/g, '|')
const LOGO: ResolvedImage = { src: '/logo.webp', alt: 'Logo', unoptimized: false }

const pick = (id: string, over: Partial<Pick> = {}): Pick => ({
  listingId: id,
  name: `Place ${id}`,
  href: `/atlanta-ga/business/${id}`,
  imageSrc: null,
  categoryId: 'food',
  categoryName: 'Restaurants',
  cityName: 'Atlanta',
  cityId: 'atl',
  reasonKind: 'interest',
  reason: 'Matches Your Interests',
  ...over,
})
const looked = (id: string, over: Partial<LookedPlace> = {}): LookedPlace => ({
  listingId: id,
  name: `Place ${id}`,
  href: `/p/${id}`,
  imageSrc: null,
  categoryId: 'food',
  categoryName: 'Restaurants',
  cityId: 'atl',
  cityName: 'Atlanta',
  ownerUserId: null,
  ...over,
})
const none = sidePlan({ news: [], week: [], hasPlace: true, city: null })

describe('the order: Find, Then Go', () => {
  const inOrder = (src: string, tags: string[]) => {
    const at = tags.map((t) => src.indexOf(t))
    expect(at.every((i) => i > 0), tags.filter((_, i) => at[i]! < 0).join()).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  }

  it('members: find, tune, pick up, this week, plan, look back, account', () => {
    inOrder(read('components/account/refresh/member/RefreshMemberHome.tsx'), [
      '<ForYouGreeting',
      '<FindsIsland',
      '<TuneChips',
      '<PickUpIsland',
      '<WeekRowIsland',
      '<PlanDayIsland',
      '<YourMonthIsland',
      '<AccountRows',
      '<MemberFooter',
    ])
  })

  it('members: This Week is always in its spot, never moved beside the find', () => {
    const src = read('components/account/refresh/member/RefreshMemberHome.tsx')
    expect(src).toMatch(/<FindsIsland \{\.\.\.reads\} now=\{now\} \/>/)
    expect(src).toContain('weekBeside = false')
    expect(src.match(/<WeekRowIsland /g)).toHaveLength(1)
  })

  it('owners: the business half, then finds, plan, look back, account', () => {
    const src = read('components/account/refresh/owner/RefreshOwnerHome.tsx')
    inOrder(src, ['<ForYouGreeting', '<OwnerCoverCard', '<ThenWhenYouHaveTime', '<FindsIsland', '<PlanDayIsland', '<YourMonthIsland', '<AccountRows'])
    expect(src).toMatch(/<FindsIsland [^>]*weekBeside/)
    expect(src).not.toContain('<WeekRowIsland')
  })

  it('a change to interests never closes its own panel (433): it is outside the finds block', () => {
    const src = read('components/account/refresh/member/RefreshMemberHome.tsx')
    expect(src.slice(src.indexOf('<FindsIsland'), src.indexOf('<TuneChips'))).toContain('</Suspense>')
  })
})

describe('whatAndWhere', () => {
  it('says what it is and where, with the state when out of town', () => {
    expect(whatAndWhere(pick('a'))).toBe('Restaurants · Atlanta')
    expect(whatAndWhere(pick('a', { cityName: 'Washington', stateCode: 'DC', away: true }))).toBe('Restaurants · Washington, DC')
    expect(whatAndWhere(pick('a', { cityName: null }))).toBe('Restaurants')
    expect(whatAndWhere(pick('a', { categoryName: null }))).toBe('Atlanta')
    expect(whatAndWhere(pick('a', { cityName: null, categoryName: null }))).toBeUndefined()
  })
})

describe('Short Text Cards', () => {
  const cards: [string, (over: { imageSrc?: string; logo?: typeof LOGO }) => string][] = [
    ['the big find', (o) => renderToStaticMarkup(createElement(FoundForYou, { pick: pick('a', o), side: none }))],
    ['More Finds', (o) => renderToStaticMarkup(createElement(MoreFinds, { picks: [pick('a', o)], dropLine: 'New on Thursdays.' }))],
    ['Pick Up', (o) => renderToStaticMarkup(createElement(PickUpSquares, { places: [looked('a', o)] }))],
  ]

  it.each(cards)('%s with neither: words only, the name once', (_, render) => {
    const out = render({})
    expect(out).toContain('data-type-led="true"')
    expect(out).not.toContain('<img')
    expect(out).not.toMatch(/aspect-|min-h-\[/)
    expect(count(words(out), 'Place a')).toBe(1)
    expect(out).toContain('Restaurants · Atlanta')
  })

  it.each(cards)('%s with a logo: the logo, still a text card', (_, render) => {
    const out = render({ logo: LOGO })
    expect(out).toContain('data-type-led="true"')
    expect(out.match(/<img/g)).toHaveLength(1)
    expect(out).toContain('src="/logo.webp" alt=""')
    expect(count(words(out), 'Place a')).toBe(1)
  })

  it.each(cards)('%s with a photo: the photo card, no logo', (_, render) => {
    const out = render({ imageSrc: '/photo.webp', logo: LOGO })
    expect(out).not.toContain('data-type-led')
    expect(out).toContain('/photo.webp')
    expect(out).not.toContain('/logo.webp')
    expect(count(words(out), 'Place a')).toBe(1)
  })

  it('More Finds: text cards share a height, but never stretch to a photo card', () => {
    const list = (picks: Pick[]) => renderToStaticMarkup(createElement(MoreFinds, { picks, dropLine: '' })).match(/<ul class="([^"]*)"/)![1]
    expect(list([pick('a'), pick('b')])).not.toContain('items-start')
    expect(list([pick('a', { imageSrc: '/a.webp' }), pick('b')])).toContain('items-start')
  })

  it('Pick Up: the newest 3 on phone across photos and text, and no empty list', () => {
    const photo = { imageSrc: '/x.webp' }
    const out = renderToStaticMarkup(
      createElement(PickUpSquares, { places: [looked('a'), looked('b'), looked('c'), looked('d', photo), looked('e', photo), looked('f')] })
    )
    expect(out.match(/<li class="hidden lg:block"/g)).toHaveLength(3)
    // Both photo places are past the first 3, so their list is desktop only.
    expect(out).toMatch(/<ul class="[^"]*grid-cols-3[^"]*hidden lg:grid"/)
  })
})

describe('This Week Near You', () => {
  const card = (over: Partial<WeekCard> = {}): WeekCard =>
    ({
      key: 'e1',
      kind: 'event',
      listingId: 'l1',
      title: 'Porch Concert',
      href: '/atlanta-ga/event/porch',
      byline: 'Sat 7 PM',
      listingName: 'Porch House',
      imageSrc: null,
      sortAt: '2026-12-26T00:00:00Z',
      timezone: 'America/New_York',
      ...over,
    }) as WeekCard
  const week = (cards: WeekCard[]) =>
    ({ hero: cards[0] ?? null, more: cards.slice(1), city: { name: 'Atlanta', slug: 'atlanta-ga' }, hasPlace: true, window: { label: 'Dec 23 – 29' } }) as unknown as YourWeek
  const render = (cards: WeekCard[], saved: string[] = []) =>
    renderToStaticMarkup(createElement(WeekRow, { week: week(cards), savedIds: new Set(saved), timezone: null, offerEdit: false }))

  it('is a short text card with no photo: day, title, place', () => {
    const out = render([card()], ['l1'])
    expect(out).toContain('data-type-led="true"')
    expect(out).not.toContain('<img')
    expect(out).not.toContain('aspect-')
    expect(words(out)).toMatch(/Fri[^|]* · Your Place/)
    expect(count(words(out), 'Porch Concert')).toBe(1)
    expect(out).toContain('Porch House')
  })

  it('shows the logo when there is one, and keeps the photo card', () => {
    expect(render([card({ logo: LOGO })])).toContain('/logo.webp')
    const photo = render([card({ imageSrc: '/p.webp', logo: LOGO })])
    expect(photo).toContain('aspect-[3/2]')
    expect(photo).not.toContain('/logo.webp')
  })

  it('stays in its spot on a quiet week, as one line', () => {
    expect(render([])).toContain('A quiet week in Atlanta so far.')
  })
})

describe('the kit', () => {
  const FILES = [
    'components/account/refresh/TypeLedFind.tsx',
    'components/account/refresh/SectionHeading.tsx',
    'components/account/refresh/member/FoundForYou.tsx',
    'components/account/refresh/member/MoreFinds.tsx',
    'components/account/refresh/member/PickUpSquares.tsx',
    'components/account/refresh/member/PlanYourDay.tsx',
    'components/account/refresh/member/YourMonth.tsx',
    'components/account/refresh/member/BeenThere.tsx',
    'components/account/refresh/member/AccountRows.tsx',
    'components/account/forYou/TuneChips.tsx',
    'components/account/forYou/WeekRow.tsx',
  ]
  it.each(FILES)('%s: no 15px, no 700 weight, no 6px corners', (f) => {
    const src = read(f)
    expect(src).not.toContain('text-[15px]')
    expect(src).not.toMatch(/font-bold/)
    expect(src).not.toMatch(/rounded-(md|sm|\[6px\])/)
  })

  it('no gold button on white', () => {
    expect(read('components/account/forYou/TuneChips.tsx')).not.toMatch(/bg-(amber-)?gold/)
  })

  it('the loading page is light, in the shapes that follow', () => {
    const src = read('app/account/(overview)/loading.tsx')
    expect(src).toContain('<PicksSkeleton')
    expect(src).not.toMatch(/bg-(ink|deep-bg|brand-black)/)
  })
})
