// =============================================================================
// Ticket 409 (My Account round 3, members C; founder 2026-12-19).
//   * G0: the next Thursday is named in the member's zone, and lists end
//   * the greeting's one line never says "0 New"
//   * Found for You: reason as headline; type-led with no photo (DR-011, E3)
//   * beside it: Your Places, Updated, else This Week Near You, with an end card
//   * More Finds: four cards, a reason and one fact each (the place's own city, E1)
//   * Pick Up squares: 3 on phone, 6 on desktop, never a grey icon tile
//   * R06: a photo shows once per page
//   * Your Account rows, None Yet where empty; wired behind the flag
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
  SaveIconButton: (props: { listingName: string }) =>
    createElement('button', { 'data-marker': 'save', 'aria-label': `Save ${props.listingName}` }),
}))
vi.mock('@/components/account/ResumeCard', () => ({
  BusinessDraftLink: () => null,
  ResumeCard: () => createElement('div', { 'data-marker': 'resume' }),
}))

import { AccountRows } from '@/components/account/refresh/member/AccountRows'
import { FoundForYou } from '@/components/account/refresh/member/FoundForYou'
import { MoreFinds } from '@/components/account/refresh/member/MoreFinds'
import { PickUpSquares } from '@/components/account/refresh/member/PickUpSquares'
import type { LookedPlace } from '@/lib/account/lookedAt'
import type { Pick } from '@/lib/account/picks'
import {
  accountRows,
  dropLine,
  findFact,
  memberNote,
  nextDrop,
  onePhotoEach,
  sidePlan,
  type SideItem,
} from '@/lib/account/refresh/member'

const NY = 'America/New_York'
const LA = 'America/Los_Angeles'

const pick = (id: string, over: Partial<Pick> = {}): Pick => ({
  listingId: id,
  name: `Place ${id}`,
  href: `/east-point/business/${id}`,
  imageSrc: null,
  categoryId: 'food',
  categoryName: 'Food & Dining',
  cityName: 'East Point',
  cityId: 'ep',
  reasonKind: 'saved',
  reason: 'Because You Saved Ember Room',
  ...over,
})

const side = (id: string, over: Partial<SideItem> = {}): SideItem => ({
  key: id,
  label: 'New Post',
  title: `News ${id}`,
  place: `Place ${id}`,
  href: `/p/${id}`,
  imageSrc: null,
  ...over,
})

describe('G0: the next Thursday', () => {
  it('names the coming Thursday, a week on from a Thursday, in their zone', () => {
    expect(nextDrop(new Date('2026-12-20T15:00:00Z'), NY)).toBe('Dec 24') // Sunday
    expect(nextDrop(new Date('2026-12-23T15:00:00Z'), NY)).toBe('Dec 24') // Wednesday
    expect(nextDrop(new Date('2026-12-24T15:00:00Z'), NY)).toBe('Dec 31') // Thursday
    // 1 AM Thursday in New York is still Wednesday evening in Los Angeles.
    expect(nextDrop(new Date('2026-12-24T06:00:00Z'), LA)).toBe('Dec 24')
    expect(nextDrop(new Date('2026-12-31T15:00:00Z'), 'Not/AZone')).toBe('Jan 7')
    expect(dropLine(new Date('2026-12-20T15:00:00Z'), NY)).toBe('New on Thursdays. Next on Dec 24.')
  })
})

describe('the greeting line', () => {
  it('leads with news from their places, and never says 0 New', () => {
    expect(memberNote({ updated: 3, finds: 5 })).toBe('3 New From Your Places · Finds Refresh Thursday.')
    expect(memberNote({ updated: 0, finds: 5 })).toBe('5 Finds for You This Week · Finds Refresh Thursday.')
    expect(memberNote({ updated: 0, finds: 1 })).toBe('1 Find for You This Week · Finds Refresh Thursday.')
    expect(memberNote({ updated: 0, finds: 0 })).toBe('Finds Refresh Thursday.')
    expect(memberNote({ updated: 0, finds: 0 })).not.toMatch(/\b0 /)
  })
})

describe('beside Found for You', () => {
  const week = [side('w1', { label: 'Sat' }), side('w2'), side('w3'), side('w4')]

  it('is Your Places, Updated when a saved place has news, three rows at most', () => {
    const plan = sidePlan({ news: [side('a'), side('b'), side('c'), side('d')], week, hasPlace: true, city: null })
    expect(plan.kind).toBe('places')
    expect(plan.items).toHaveLength(3)
    expect(plan.weekTaken).toBe(false)
    expect(plan.more.href).toBe('/account/saved')
  })

  it('falls back to This Week Near You with no news, and takes it from lower down', () => {
    const plan = sidePlan({ news: [], week, hasPlace: true, city: { name: 'Decatur', slug: 'decatur' } })
    expect(plan).toMatchObject({ kind: 'week', title: 'This Week Near You', weekTaken: true })
    expect(plan.more).toEqual({ href: '/decatur', label: 'All of Decatur' })
  })

  it('leaves the week below when they have no home place, so the City card stays', () => {
    expect(sidePlan({ news: [], week, hasPlace: false, city: null })).toMatchObject({ kind: 'none', weekTaken: false })
    expect(sidePlan({ news: [], week: [], hasPlace: true, city: null }).kind).toBe('none')
  })
})

describe('R06: a photo once per page', () => {
  it('drops the repeat photo, in page order', () => {
    const seen = new Set<string>()
    const hero = onePhotoEach([pick('a', { imageSrc: '/x.webp' })], seen)
    const rows = onePhotoEach([side('s', { imageSrc: '/x.webp' }), side('t', { imageSrc: '/y.webp' })], seen)
    const more = onePhotoEach([pick('b', { imageSrc: '/y.webp' }), pick('c', { imageSrc: '/z.webp' })], seen)
    expect(hero[0]!.imageSrc).toBe('/x.webp')
    expect(rows.map((r) => r.imageSrc)).toEqual([null, '/y.webp'])
    expect(more.map((r) => r.imageSrc)).toEqual([null, '/z.webp'])
  })
})

describe('findFact', () => {
  it('names the city, and the state too when it is out of town (473)', () => {
    expect(findFact(pick('p', { stateCode: 'GA' }))).toBe('East Point')
    expect(findFact(pick('p', { cityName: 'Washington', stateCode: 'DC', away: true }))).toBe('Washington, DC')
    expect(findFact(pick('p', { cityName: 'Washington', away: true }))).toBe('Washington')
    expect(findFact(pick('p', { cityName: null, stateCode: 'DC', away: true }))).toBe('Food & Dining')
  })
})

describe('Found for You', () => {
  const plan = sidePlan({ news: [side('a', { imageSrc: '/a.webp' })], week: [], hasPlace: true, city: null })

  it('puts the reason before the name, with a photo', () => {
    const out = renderToStaticMarkup(createElement(FoundForYou, { pick: pick('p', { imageSrc: '/p.webp' }), side: plan }))
    expect(out).toMatch(/<h2 id="found-heading"[^>]*>Found for You<\/h2>/)
    expect(out.indexOf('Because You Saved Ember Room')).toBeLessThan(out.indexOf('Place p'))
    expect(out).toContain('alt=""')
    expect(out).toContain('aria-label="View Page, Place p"')
    expect(out).toContain('East Point')
    expect(out).toContain('lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]')
  })

  it('is set in type with no photo: no image, no scrim', () => {
    const out = renderToStaticMarkup(createElement(FoundForYou, { pick: pick('p'), side: sidePlan({ news: [], week: [], hasPlace: false, city: null }) }))
    expect(out).toContain('data-type-led="true"')
    expect(out).not.toContain('<img')
    expect(out).not.toContain('rgba(8,8,10')
    expect(out).not.toContain('find-side')
  })

  it('ends the stack beside it with an end card', () => {
    const out = renderToStaticMarkup(createElement(FoundForYou, { pick: pick('p'), side: plan }))
    expect(out).toContain('Your Places, Updated')
    expect(out).toContain('That&#x27;s everything new.')
    expect(out).toContain('href="/account/saved"')
    expect(out).toContain('href="/p/a"')
  })

  it('shows nothing when there is no pick and nothing beside it', () => {
    expect(renderToStaticMarkup(createElement(FoundForYou, { pick: null, side: sidePlan({ news: [], week: [], hasPlace: false, city: null }) }))).toBe('')
  })
})

describe('More Finds', () => {
  const out = renderToStaticMarkup(
    createElement(MoreFinds, {
      picks: [pick('a', { imageSrc: '/a.webp' }), pick('b'), pick('c', { cityName: null }), pick('d', { cityName: 'Decatur' })],
      dropLine: 'New on Thursdays. Next on Dec 24.',
    })
  )

  it('names the next Thursday and ends', () => {
    expect(out).toContain('New on Thursdays. Next on Dec 24.')
    expect(out).toContain('That&#x27;s everything new this week.')
    expect(out).toContain('aria-label="See More: More Finds"')
  })

  it('gives each card a reason and one fact from its own city', () => {
    expect(out.match(/Because You Saved Ember Room/g)).toHaveLength(4)
    expect(out).toContain('Decatur')
    expect(out).toContain('Food &amp; Dining') // no city: the category
    expect(out.match(/<img/g)).toHaveLength(1)
    expect(out.match(/data-type-led="true"/g)).toHaveLength(3)
  })
})

describe('Pick Up Where You Left Off', () => {
  const looked = (id: string, imageSrc: string | null = null): LookedPlace => ({
    listingId: id,
    name: `Place ${id}`,
    href: `/p/${id}`,
    imageSrc,
    categoryId: null,
    categoryName: null,
    cityId: null,
    cityName: null,
    ownerUserId: null,
  })

  it('shows 3 squares on phone and 6 on desktop, names set in type with no photo', () => {
    const out = renderToStaticMarkup(
      createElement(PickUpSquares, { places: ['a', 'b', 'c', 'd', 'e', 'f'].map((i) => looked(i, i === 'a' ? '/a.webp' : null)) })
    )
    expect(out.match(/<li[ >]/g)).toHaveLength(6)
    expect(out.match(/hidden lg:block/g)).toHaveLength(3)
    expect(out).toContain('aspect-square')
    expect(out).toContain('grid-cols-3')
    expect(out).toContain('lg:grid-cols-6')
  })

  it('is the draft link alone with nothing looked at', () => {
    expect(renderToStaticMarkup(createElement(PickUpSquares, { places: [] }))).toContain('data-marker="resume"')
  })
})

describe('Your Account rows', () => {
  it('reads None Yet where empty, and links every row', () => {
    const rows = accountRows({ savedCount: 0, reviewsCount: 0, collectiveSoon: false, receipts: { count: 0, pending: 0, totalCents: 0 }, claim: null })
    expect(rows.map((r) => r.title)).toEqual(['Saved Places', 'Reviews', 'Receipts', 'Settings'])
    expect(rows.slice(0, 3).map((r) => r.meta)).toEqual(['None Yet', 'None Yet', 'None Yet'])
    const out = renderToStaticMarkup(createElement(AccountRows, { rows }))
    expect(out.match(/<a /g)).toHaveLength(4)
    expect(out).toContain('min-h-14')
  })

  it('carries counts, a pending receipt and a claim', () => {
    const rows = accountRows({
      savedCount: 1,
      reviewsCount: 4,
      collectiveSoon: false,
      receipts: { count: 3, pending: 1, totalCents: 4200 },
      claim: { pending: false, status: 'approved' },
    })
    expect(rows.map((r) => r.meta)).toEqual(['1 Place', '4 Published', '1 Pending', 'Approved', 'Email, City, Alerts'])
    expect(rows[2]!.strong).toBe(true)
    expect(accountRows({ savedCount: 2, reviewsCount: 0, collectiveSoon: true, receipts: null, claim: null })[2]!.meta).toBe('Opening Soon')
  })
})

describe('the page', () => {
  const src = readFileSync(path.join(process.cwd(), 'app/account/(overview)/page.tsx'), 'utf8')
  const home = readFileSync(path.join(process.cwd(), 'components/account/refresh/member/RefreshMemberHome.tsx'), 'utf8')

  it('gives members the round 3 page only behind FEATURE_ACCOUNT_REFRESH, round 2 otherwise', () => {
    expect(src).toMatch(/if \(isFeatureEnabled\('accountRefresh'\)\) \{\s*return \(\s*<RefreshMemberHome/)
    expect(src).toContain('<ForYouHome')
  })

  it('keeps the order: greeting, finds, Pick Up, This Week, rows', () => {
    const order = ['<ForYouGreeting', '<FindsIsland', '<PickUpIsland', '<WeekBelowIsland', '<AccountRows'].map((t) => home.indexOf(t))
    expect(order.every((i) => i > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })
})
