// Ticket 382 (My Account H5): Since You Last Came.
//   * the window: 7 days on a first visit, the same window within 30 minutes,
//     since the last visit otherwise, never more than 30 days
//   * five rows at most, two per business, new places only to fill (two at most), newest first
//   * the label: "This Past Week" or "Since Mon, Dec 14" in the member's zone
//   * loadSinceLastCame reads quietly and writes nothing; a missing table is a first visit
//   * bumpVisit upserts the next window and never throws

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fakeService, type Answer, type FakeQuery } from './helpers/fakeService'
import {
  composeSince,
  NEW_PLACES_MAX,
  PER_BUSINESS,
  SINCE_MAX,
  sinceLabel,
  visitWindow,
  type SinceItem,
} from '@/lib/account/sinceLastCame'
import { postsSince, type PostRow } from '@/lib/listings/savedPosts'

const flags = vi.hoisted(() => ({ coupons: false, happeningNow: true }))
vi.mock('@/lib/env', async (orig) => ({
  ...(await orig<typeof import('@/lib/env')>()),
  isFeatureEnabled: (k: string) => Boolean((flags as Record<string, boolean>)[k]),
}))

import { bumpVisit, loadSinceLastCame } from '@/lib/account/sinceLastCameData'

const NOW = new Date('2026-12-17T17:00:00Z')
const MIN = 60 * 1000
const DAY = 24 * 60 * MIN
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString()

// ─── The window ──────────────────────────────────────────────────────────────

describe('visitWindow', () => {
  it('looks back 7 days on a first visit', () => {
    const w = visitWindow(null, NOW)
    expect(w.firstVisit).toBe(true)
    expect(w.from.toISOString()).toBe(ago(7 * DAY))
    expect(w.next).toEqual({ seen_at: NOW.toISOString(), window_from: ago(7 * DAY) })
  })

  it('keeps the same window when they come back within 30 minutes', () => {
    const w = visitWindow({ seen_at: ago(10 * MIN), window_from: ago(3 * DAY) }, NOW)
    expect(w.firstVisit).toBe(false)
    expect(w.from.toISOString()).toBe(ago(3 * DAY))
    expect(w.next.window_from).toBe(ago(3 * DAY))
  })

  it('starts from the last visit after 30 minutes', () => {
    const w = visitWindow({ seen_at: ago(2 * DAY), window_from: ago(9 * DAY) }, NOW)
    expect(w.from.toISOString()).toBe(ago(2 * DAY))
    expect(w.next).toEqual({ seen_at: NOW.toISOString(), window_from: ago(2 * DAY) })
  })

  it('never looks back more than 30 days, nor into the future', () => {
    expect(visitWindow({ seen_at: ago(90 * DAY), window_from: ago(90 * DAY) }, NOW).from.toISOString()).toBe(
      ago(30 * DAY)
    )
    expect(visitWindow({ seen_at: ago(-DAY), window_from: ago(-DAY) }, NOW).from.toISOString()).toBe(NOW.toISOString())
  })

  it('treats a broken row as a first look, not a crash', () => {
    const w = visitWindow({ seen_at: 'nope', window_from: 'nope' }, NOW)
    expect(w.from.toISOString()).toBe(ago(7 * DAY))
  })
})

// ─── The caps ────────────────────────────────────────────────────────────────

const item = (key: string, listingId: string, at: number, kind: SinceItem['kind'] = 'post'): SinceItem => ({
  key,
  kind,
  title: key,
  byline: listingId,
  href: `/x/${key}`,
  listingId,
  at,
})

describe('composeSince', () => {
  it('shows five at most, newest first', () => {
    const out = composeSince([1, 2, 3, 4, 5, 6, 7].map((n) => item(`p${n}`, `b${n}`, n)))
    expect(out).toHaveLength(SINCE_MAX)
    expect(out.map((i) => i.key)).toEqual(['p7', 'p6', 'p5', 'p4', 'p3'])
  })

  it('takes two per business, so one busy page can’t fill it', () => {
    const out = composeSince([item('a1', 'A', 9), item('a2', 'A', 8), item('a3', 'A', 7), item('b1', 'B', 1)])
    expect(out.filter((i) => i.listingId === 'A')).toHaveLength(PER_BUSINESS)
    expect(out.map((i) => i.key)).toEqual(['a1', 'a2', 'b1'])
  })

  it('adds new places only to fill, two at most, after the saved ones', () => {
    const saved = [item('p1', 'A', 1), item('p2', 'B', 2), item('p3', 'C', 3), item('p4', 'D', 4)]
    const fresh = [item('n1', 'N1', 50, 'new'), item('n2', 'N2', 60, 'new'), item('n3', 'N3', 70, 'new')]
    const out = composeSince([...fresh, ...saved])
    expect(out).toHaveLength(SINCE_MAX)
    expect(out.filter((i) => i.kind === 'new').map((i) => i.key)).toEqual(['n3'])
    const roomy = composeSince([item('p1', 'A', 1), ...fresh])
    expect(roomy.filter((i) => i.kind === 'new')).toHaveLength(NEW_PLACES_MAX)
  })

  it('is empty when nothing is new', () => {
    expect(composeSince([])).toEqual([])
  })
})

describe('sinceLabel', () => {
  it('says This Past Week on a first visit', () => {
    expect(sinceLabel(new Date(ago(7 * DAY)), true, 'America/New_York')).toBe('This Past Week')
  })

  it('names the day of the last visit in the member’s zone', () => {
    expect(sinceLabel(new Date('2026-12-14T15:00:00Z'), false, 'America/New_York')).toBe('Since Mon, Dec 14')
    // 03:00 UTC Tuesday is still Monday evening in Los Angeles.
    expect(sinceLabel(new Date('2026-12-15T03:00:00Z'), false, 'America/Los_Angeles')).toBe('Since Mon, Dec 14')
  })
})

// ─── Posts since a moment (shared with the new-post alert) ───────────────────

const post = (over: Record<string, unknown> = {}): PostRow =>
  ({
    id: 'post1',
    listing_id: 'bakery',
    headline: 'Pies Are Back',
    body: 'Saturday pickup.',
    image_path: null,
    button_label: null,
    button_url: null,
    starts_at: ago(1 * DAY),
    ends_at: ago(-3 * DAY),
    status: 'active',
    created_at: ago(1 * DAY),
    listings: {
      name: 'Sweet Auburn Bakery',
      slug: 'sweet-auburn-bakery',
      entity_type: 'business',
      tier: 'starter',
      cities: { slug: 'atlanta' },
    },
    ...over,
  }) as unknown as PostRow

describe('postsSince', () => {
  it('keeps live posts that started after the moment', () => {
    expect(postsSince([post()], new Date(ago(2 * DAY)), NOW)).toMatchObject([
      { id: 'post1', listingId: 'bakery', businessName: 'Sweet Auburn Bakery', href: '/atlanta/business/sweet-auburn-bakery' },
    ])
    expect(postsSince([post()], new Date(ago(12 * 60 * MIN)), NOW)).toEqual([])
  })

  it('drops posts a free page can’t show', () => {
    const free = post({ listings: { ...post().listings!, tier: null } })
    expect(postsSince([free], new Date(ago(2 * DAY)), NOW)).toEqual([])
  })
})

// ─── loadSinceLastCame ───────────────────────────────────────────────────────

const CITY = { id: 'atl', name: 'Atlanta', slug: 'atlanta' }

describe('loadSinceLastCame', () => {
  beforeEach(() => {
    flags.coupons = false
    flags.happeningNow = true
  })

  function service(over: (q: FakeQuery) => Answer | undefined = () => undefined) {
    return fakeService({
      answer: (q) => {
        const o = over(q)
        if (o) return o
        if (q.table === 'account_visits')
          return { data: { seen_at: '2026-12-15T15:00:00Z', window_from: '2026-12-10T15:00:00Z' } }
        if (q.table === 'saves') return { data: [{ listing_id: 'bakery' }, { listing_id: 'org' }] }
        if (q.table === 'profiles') return { data: { city_id: 'atl', home_place_geoid: '1304000', cities: CITY } }
        if (q.table === 'notification_prefs') return { data: { timezone: 'America/New_York' } }
        if (q.table === 'categories') return { data: [{ id: 'food', slug: 'food', parent_id: null }] }
        if (q.table === 'listing_posts') return {
            data: [
              post(),
              // An older post on the other saved page: in a first week's look, not since Tuesday.
              post({
                id: 'old',
                listing_id: 'org',
                starts_at: ago(5 * DAY),
                created_at: ago(5 * DAY),
                listings: { ...post().listings!, name: 'Westside Collective', slug: 'westside' },
              }),
            ],
          }
        if (q.table === 'listing_details_event')
          return {
            data: [
              {
                organizer_listing_id: 'org',
                starts_at: ago(-4 * DAY),
                listings: {
                  id: 'ev1',
                  name: 'Kwanzaa Market',
                  slug: 'kwanzaa-market',
                  entity_type: 'event',
                  published_at: ago(6 * 60 * MIN),
                  cities: { slug: 'atlanta' },
                },
              },
            ],
          }
        if (q.table === 'listings' && q.filters.some(([k, c]) => k === 'in' && c === 'id'))
          return { data: [{ id: 'org', name: 'Westside Collective' }] }
        if (q.table === 'listings')
          return {
            data: [
              { id: 'bakery', name: 'Saved Already', slug: 'b', entity_type: 'business', published_at: ago(DAY) },
              {
                id: 'new1',
                name: 'Fresh Grocer',
                slug: 'fresh-grocer',
                entity_type: 'business',
                published_at: ago(2 * DAY),
                categories: { name: 'Food' },
                cities: { slug: 'atlanta' },
              },
            ],
          }
        return { data: [] }
      },
    })
  }

  it('lists what’s new since the last visit, newest first, and writes nothing', async () => {
    const svc = service()
    const since = await loadSinceLastCame(svc.client as never, 'u1', { interests: ['food'], now: NOW })
    expect(since.firstVisit).toBe(false)
    expect(since.from).toBe('2026-12-15T15:00:00.000Z')
    expect(since.label).toBe('Since Tue, Dec 15')
    expect(since.items.map((i) => [i.kind, i.title, i.byline])).toEqual([
      ['event', 'Kwanzaa Market', 'Westside Collective'],
      ['post', 'Pies Are Back', 'Sweet Auburn Bakery'],
      ['new', 'Fresh Grocer', 'Food'],
    ])
    expect(svc.queries.every((q) => q.op === 'select')).toBe(true)

    const ev = svc.queries.find((q) => q.table === 'listing_details_event')
    // The event's own listing, not the organiser's: a bare listings embed is refused (PGRST201).
    expect(ev?.cols).toContain('listings!listing_details_event_listing_id_fkey!inner(')
    expect(ev?.filters).toContainEqual(['in', 'organizer_listing_id', ['bakery', 'org']])
    expect(ev?.filters).toContainEqual(['gte', 'listings.published_at', since.from])
    // Deals stay off while coupons is closed.
    expect(svc.queries.some((q) => q.table === 'listing_deals')).toBe(false)
  })

  it('reads a missing table as a first visit', async () => {
    const svc = service((q) =>
      q.table === 'account_visits' ? { error: { code: '42P01', message: 'relation does not exist' } } : undefined
    )
    const since = await loadSinceLastCame(svc.client as never, 'u1', { interests: ['food'], now: NOW })
    expect(since.firstVisit).toBe(true)
    expect(since.label).toBe('This Past Week')
    expect(since.from).toBe(ago(7 * DAY))
    // The older post now falls inside the week.
    expect(since.items.filter((i) => i.kind === 'post')).toHaveLength(2)
  })

  it('with no saves and no interests, shows nothing and asks for little', async () => {
    const svc = service((q) => (q.table === 'saves' ? { data: [] } : undefined))
    const since = await loadSinceLastCame(svc.client as never, 'u1', { interests: [], now: NOW })
    expect(since.items).toEqual([])
    expect(svc.queries.some((q) => q.table === 'listing_posts' || q.table === 'listing_details_event')).toBe(false)
  })

  it('a failed read drops that source, not the block', async () => {
    const svc = service((q) => (q.table === 'listing_posts' ? { error: { message: 'boom' } } : undefined))
    const since = await loadSinceLastCame(svc.client as never, 'u1', { interests: ['food'], now: NOW })
    expect(since.items.map((i) => i.kind)).toEqual(['event', 'new'])
  })
})

// ─── bumpVisit ───────────────────────────────────────────────────────────────

describe('bumpVisit', () => {
  it('writes the next window for this visit', async () => {
    const svc = fakeService({
      answer: (q) =>
        q.table === 'account_visits' && q.op === 'select'
          ? { data: { seen_at: ago(2 * DAY), window_from: ago(9 * DAY) } }
          : undefined,
    })
    await bumpVisit(svc.client as never, 'u1', NOW)
    const up = svc.queries.find((q) => q.op === 'upsert')
    expect(up?.table).toBe('account_visits')
    expect(up?.rows).toEqual({ user_id: 'u1', seen_at: NOW.toISOString(), window_from: ago(2 * DAY) })
  })

  it('never throws, even when the table is missing', async () => {
    const broken = {
      from() {
        throw new Error('relation "account_visits" does not exist')
      },
    }
    await expect(bumpVisit(broken as never, 'u1', NOW)).resolves.toBeUndefined()
  })
})
