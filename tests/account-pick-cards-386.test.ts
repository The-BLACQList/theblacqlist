// =============================================================================
// Ticket 386 (My Account round 2): Your Pick This Week and More Picks for You.
//   * the pick week turns over on Thursday, in the member's own zone
//   * the cover and the wide cards show the reason, name, place and Save
//   * Save is never inside the link
//   * no picks: nothing shows, no gap
//   * on the page for members only, with FEATURE_ACCOUNT_FOR_YOU on, under the greeting
// =============================================================================

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ loadPicks: vi.fn() }))
vi.mock('@/lib/account/picksData', () => ({ loadPicks: mocks.loadPicks }))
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

import { MorePicks } from '@/components/account/forYou/MorePicks'
import { PickCover } from '@/components/account/forYou/PickCover'
import { PicksIsland } from '@/components/account/forYou/PicksIsland'
import { pickWeekOf, type Pick } from '@/lib/account/picks'

const pickOf = (id: string, over: Partial<Pick> = {}): Pick => ({
  listingId: id,
  name: `Place ${id}`,
  href: `/atlanta/b/${id}`,
  imageSrc: `https://img.test/${id}.jpg`,
  categoryId: 'beauty',
  categoryName: 'Beauty & Grooming',
  cityName: 'Atlanta',
  cityId: 'atl',
  reasonKind: 'new',
  reason: 'New in Atlanta',
  ...over,
})

describe('the pick week', () => {
  const NY = 'America/New_York'
  it('turns over at midnight going into Thursday, local', () => {
    // 2026-12-16 is a Wednesday.
    const wedLate = new Date('2026-12-17T04:59:00Z') // Wed 11:59 PM in New York
    const thuEarly = new Date('2026-12-17T05:01:00Z') // Thu 12:01 AM in New York
    const nextWed = new Date('2026-12-24T04:00:00Z') // Wed 11:00 PM, a week on
    expect(pickWeekOf(wedLate, NY)).not.toBe(pickWeekOf(thuEarly, NY))
    expect(pickWeekOf(thuEarly, NY)).toBe(pickWeekOf(nextWed, NY))
  })

  it('follows the member’s zone, not the server’s', () => {
    const at = new Date('2026-12-17T06:30:00Z') // Thu in New York, still Wed in Los Angeles
    expect(pickWeekOf(at, NY)).not.toBe(pickWeekOf(at, 'America/Los_Angeles'))
  })
})

describe('PickCover', () => {
  it('shows the reason, name, place, View Page and Save, with Save outside the link', () => {
    const html = renderToStaticMarkup(
      createElement(PickCover, { pick: pickOf('shea', { name: 'Shea Studio', reason: 'Because You Saved Glow' }) })
    )
    expect(html).toContain('Your Pick This Week')
    expect(html).toContain('Because You Saved Glow')
    expect(html).toContain('Shea Studio')
    expect(html).toContain('Beauty &amp; Grooming · Atlanta')
    expect(html).toContain('View Page')
    expect(html).toContain('href="/atlanta/b/shea"')
    expect(html).toMatch(/<\/a><button data-marker="save"/)
  })

  it('uses the brand fallback when there is no photo', () => {
    const html = renderToStaticMarkup(createElement(PickCover, { pick: pickOf('x', { imageSrc: null }) }))
    expect(html).not.toContain('<img src="https://img.test')
  })
})

describe('MorePicks', () => {
  it('lays the picks out as wide cards in a swipe row, each with its reason and Save', () => {
    const picks = [pickOf('a'), pickOf('b', { reason: 'Popular in Atlanta' }), pickOf('c'), pickOf('d')]
    const html = renderToStaticMarkup(createElement(MorePicks, { picks }))
    expect(html).toContain('More Picks for You')
    expect(html).toContain('New Picks Every Thursday')
    expect(html).toContain('data-marker="row"')
    expect(html.match(/<article/g)).toHaveLength(4)
    expect(html.match(/data-marker="save"/g)).toHaveLength(4)
    expect(html).toContain('Popular in Atlanta')
    expect(html.match(/<\/a><button data-marker="save"/g)).toHaveLength(4)
  })

  it('shows nothing with no picks', () => {
    expect(renderToStaticMarkup(createElement(MorePicks, { picks: [] }))).toBe('')
  })
})

describe('PicksIsland', () => {
  beforeEach(() => mocks.loadPicks.mockReset())
  const props = { supabase: {} as never, userId: 'u1', interests: ['food'] }

  it('reads the member’s picks and shows the cover, then the row', async () => {
    mocks.loadPicks.mockResolvedValue({ cover: pickOf('c'), more: [pickOf('m')] })
    const el = (await PicksIsland(props)) as { props: { children: { type: unknown }[] } }
    expect(el.props.children.map((k) => k.type)).toEqual([PickCover, MorePicks])
    expect(mocks.loadPicks).toHaveBeenCalledWith(props.supabase, 'u1', { interests: ['food'] })
  })

  it('shows nothing, and leaves no gap, with no picks', async () => {
    mocks.loadPicks.mockResolvedValue({ cover: null, more: [] })
    expect(await PicksIsland(props)).toBeNull()
  })
})

describe('on the page', () => {
  const src = readFileSync(path.resolve(__dirname, '..', 'app/account/(overview)/page.tsx'), 'utf8')
  const forYouReturn = src.slice(src.indexOf('if (forYou) {'), src.indexOf('if (memberHome) {'))

  it('is for members with both flags on', () => {
    expect(src).toContain("const forYou = memberHome && isFeatureEnabled('accountForYou')")
    expect(src.indexOf('if (forYou) {')).toBeLessThan(src.indexOf('if (memberHome) {'))
  })

  it('puts the picks right under the greeting, streamed behind Suspense', () => {
    // 389: the For You page moved into ForYouHome; the picks follow the greeting there.
    const home = readFileSync(path.resolve(__dirname, '..', 'components/account/forYou/ForYouHome.tsx'), 'utf8')
    expect(forYouReturn).toContain('<ForYouHome')
    expect(home).toMatch(
      /\/>\s*<div id="picks"[^>]*>\s*<Suspense fallback=\{<PicksSkeleton \/>\}>\s*<PicksIsland supabase=\{supabase\} userId=\{userId\} interests=\{interests\} \/>/
    )
    expect(home.indexOf('<ForYouGreeting')).toBeLessThan(home.indexOf('<PicksIsland'))
  })
})
