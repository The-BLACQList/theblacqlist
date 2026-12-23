/**
 * Ticket 476 (founder 12-23): Quick Plan and Pick a Kind of Day. Each kind
 * leads with what it's about, only kinds that really build are offered, a date
 * differs by day and night, Self-Care has one appointment marked Book Ahead,
 * and appointments stay out of every other day.
 */
import { render as renderEmail } from '@react-email/components'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock('next/image', () => ({ default: (p: { src: string; alt: string }) => createElement('img', { src: p.src, alt: p.alt }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn(), createServiceClient: vi.fn() }))
vi.mock('@/lib/actions/account/tellUsYourDay', () => ({ tellUsYourDayAction: vi.fn() }))
vi.mock('@/lib/notify/send', () => ({ claimSend: vi.fn() }))

import { DayPlanner, type DayPlannerProps } from '@/components/account/plan/DayPlanner'
import { PlanYourDay } from '@/components/account/refresh/member/PlanYourDay'
import { dayCalendar } from '@/lib/account/dayCalendar'
import { buildKind, choiceLabel, DAY_KINDS, keepsTo, kindsFor, PACES, windowFor, type Choice, type Pace } from '@/lib/account/dayKinds'
import { interestOf, nearestRows, type ListingRow } from '@/lib/account/dayPlanData'
import { buildDay, retime, startFrom, swapOptions, visitKind, type BuildOptions, type Busy, type PlannerPlace } from '@/lib/account/dayPlanner'
import { whyOf } from '@/lib/account/dayWords'
import { DayPlanEmail } from '@/lib/email/templates/habit-alerts'
import { emailItems } from '@/lib/notify/dayReminder'

const PARENT: Record<string, string> = { 'Clothing Boutiques': 'Fashion & Apparel', 'Gift Shops': 'Retail & Gifts', Bookstores: 'Books & Publishing' }
let n = 0
/** A place in this category, a little further out each time. */
function spot(category: string, over: Partial<PlannerPlace> = {}): PlannerPlace {
  n += 1
  const id = over.id ?? `${category}-${n}`
  return {
    id,
    name: id,
    href: `/b/${id}`,
    imageSrc: null,
    area: category,
    kind: visitKind(category, PARENT[category]),
    source: 'nearby',
    lat: 33.75 + n * 0.0004,
    lng: -84.39,
    street: '1 Example St',
    city: 'Atlanta',
    state: 'GA',
    zip: '30303',
    hours: null,
    closed: false,
    event: null,
    category,
    ...over,
  }
}

const FOOD = ['Restaurants', 'Restaurants', 'Food Trucks', 'Cafes & Coffee', 'Bakeries & Pastry Shops', 'Ice Cream & Desserts']
const TO_DO = ['Clothing Boutiques', 'Gift Shops', 'Bookstores', 'Museums & Galleries', 'Museums & Galleries', 'Theater & Performing Arts', 'Bars & Lounges', 'Yoga & Pilates', 'Fitness Studios']
const CARE = ['Hair Salons', 'Massage Therapy', 'Nail Salons & Spas']
const city = [...FOOD, ...TO_DO, ...CARE, 'Mental Health, Therapy & Counseling'].map((c) => spot(c))
const origin = { lat: 33.75, lng: -84.39 }

const optsFor = (over: Partial<BuildOptions> = {}, now: number | null = null) => (c: Choice): BuildOptions => {
  const w = windowFor(c)
  return { start: startFrom(w.start, now), until: w.until, busy: [], mode: 'drive', origin, ...over }
}
function day(c: Choice, pace: Pace = 'full', pool = city, over: Partial<BuildOptions> = {}) {
  const opts = optsFor(over)(c)
  const built = buildKind(pool, c, pace, opts)
  return { built, timed: retime(built.stops, new Map(pool.map((p) => [p.id, p])), opts) }
}
const cats = (c: Choice, pace: Pace = 'full', pool = city, over: Partial<BuildOptions> = {}) => day(c, pace, pool, over).timed.map((t) => t.place.category)
const labels = (pool: readonly PlannerPlace[], f = optsFor()) => kindsFor(pool, f).map((k) => k.key)
const CHOICES: Choice[] = [
  ...DAY_KINDS.filter((k) => k.key !== 'date').map((k) => ({ kind: k.key })),
  { kind: 'date', half: 'day' },
  { kind: 'date', half: 'night' },
]

describe('the eight kinds', () => {
  it('are the founder picks, in order', () => {
    expect(DAY_KINDS.map((k) => k.label)).toEqual(['Good Food', 'Shop Around', 'Art & Culture', 'Get Moving', 'Slow Day', 'Night Out', 'Date Day or Night', 'Self-Care'])
    expect(labels(city)).toEqual(DAY_KINDS.map((k) => k.key))
  })

  it.each(CHOICES.map((c) => [choiceLabel(c), c] as const))('%s keeps its pace, its times and its lead', (_name, c) => {
    for (const { key } of PACES) {
      const { built, timed } = day(c, key)
      const w = windowFor(c)
      expect(built.leads).toBeGreaterThan(0)
      expect(timed.length).toBeGreaterThanOrEqual(2)
      expect(timed.length).toBeLessThanOrEqual(key === 'easy' ? 3 : 6)
      expect(timed.every((t) => t.starts >= w.start && t.ends <= w.until)).toBe(true)
      expect(new Set(timed.map((t) => t.place.id)).size).toBe(timed.length)
    }
  })

  it('leads with what each is about', () => {
    expect(cats({ kind: 'food' }, 'easy').every((c) => FOOD.includes(c!))).toBe(true)
    expect(cats({ kind: 'shop' })).toEqual(expect.arrayContaining(['Clothing Boutiques', 'Gift Shops']))
    expect(cats({ kind: 'art' })).toContain('Museums & Galleries')
    // A bakery is a coffee stop too.
    expect(day({ kind: 'slow' }).timed.map((t) => t.place.kind)).toContain('coffee')
    expect(cats({ kind: 'slow' })).toContain('Bookstores')
    expect(cats({ kind: 'night' })[0]).toMatch(/Restaurants|Food Trucks/)
    expect(cats({ kind: 'night' }).some((c) => c === 'Bars & Lounges' || c === 'Theater & Performing Arts')).toBe(true)
    // One workout, not a day of them.
    expect(cats({ kind: 'move' }).filter((c) => c === 'Yoga & Pilates' || c === 'Fitness Studios')).toHaveLength(1)
  })

  it('works around Busy times', () => {
    const busy: Busy[] = [{ starts: 13 * 60, ends: 14 * 60 }]
    for (const c of CHOICES.filter((x) => windowFor(x).start < 12 * 60)) {
      for (const t of day(c, 'full', city, { busy }).timed) expect(t.ends <= 13 * 60 || t.starts >= 14 * 60).toBe(true)
    }
  })
})

describe('only kinds that can really build', () => {
  it('hides a kind the area cannot fill', () => {
    const noCare = city.filter((p) => p.kind !== 'care')
    expect(labels(noCare)).not.toContain('care')
    expect(labels(city.filter((p) => !['Yoga & Pilates', 'Fitness Studios'].includes(p.category!)))).not.toContain('move')
    expect(labels(FOOD.map((c) => spot(c)))).toContain('food')
    expect(labels(FOOD.map((c) => spot(c)))).not.toContain('art')
    expect(labels([])).toEqual([])
    // One stop isn't a kind of day.
    expect(labels([spot('Museums & Galleries')])).toEqual([])
  })

  it('hides what no longer fits late today', () => {
    const late = labels(city, optsFor({}, 17 * 60 + 15))
    expect(late).not.toContain('art')
    expect(late).not.toContain('care')
    expect(late).toContain('night')
  })
})

describe('no area set', () => {
  it('fills the day in the city with the most to do, not the first with two stops', () => {
    // A coffee shop and a restaurant in Savannah come first; Atlanta has the shops and museums.
    const savannah = { lat: 32.08, lng: -81.09, city: 'Savannah' }
    const small = [spot('Cafes & Coffee', savannah), spot('Restaurants', savannah)]
    const slow: Choice = { kind: 'slow' }
    expect(day(slow, 'full', small, { origin: null }).built.stops).toHaveLength(2)
    const { timed } = day(slow, 'full', [...small, ...city], { origin: null })
    expect(timed.length).toBeGreaterThan(2)
    expect(new Set(timed.map((t) => t.place.city)).size).toBe(1)
  })

  it('stays with the member’s saves', () => {
    const savannah = { lat: 32.08, lng: -81.09, city: 'Savannah', source: 'saved' as const }
    const small = [spot('Cafes & Coffee', savannah), spot('Restaurants', savannah)]
    const { timed } = day({ kind: 'slow' }, 'full', [...small, ...city], { origin: null })
    expect(timed.map((t) => t.place.city)).toEqual(['Savannah', 'Savannah'])
  })
})

describe('Date Day or Night', () => {
  it('is a different day by day and by night', () => {
    const byDay = day({ kind: 'date', half: 'day' }).timed
    const byNight = day({ kind: 'date', half: 'night' }).timed
    expect(byDay.some((t) => ['Museums & Galleries', 'Bookstores'].includes(t.place.category!))).toBe(true)
    expect(byDay.every((t) => t.ends <= 18 * 60)).toBe(true)
    expect(byNight[0]!.place.category).toBe('Restaurants')
    expect(byNight[0]!.starts).toBeGreaterThanOrEqual(17 * 60)
  })

  it('sits down to eat: no food trucks, in the day or in Change', () => {
    const trucks = [...city.filter((p) => p.category !== 'Restaurants'), spot('Food Trucks')]
    expect(labels(trucks)).not.toContain('date')
    for (const half of ['day', 'night'] as const) expect(cats({ kind: 'date', half })).not.toContain('Food Trucks')
    expect(keepsTo({ kind: 'date', half: 'night' }, spot('Food Trucks'))).toBe(false)
    expect(keepsTo({ kind: 'food' }, spot('Food Trucks'))).toBe(true)
  })

  it('offers only the half the area can fill', () => {
    const halves = (pool: PlannerPlace[]) => kindsFor(pool, optsFor()).find((k) => k.key === 'date')?.halves
    expect(halves(city)).toEqual(['night', 'day'])
    expect(halves([spot('Restaurants'), spot('Museums & Galleries')])).toEqual(['day'])
    expect(halves([spot('Restaurants'), spot('Bars & Lounges')])).toEqual(['night'])
  })

  it('never claims more than a listing says', () => {
    const words = DAY_KINDS.map((k) => `${k.label} ${k.sub}`).join(' ')
    expect(words).not.toMatch(/romantic|partner|couple|husband|wife|him|her\b|love/i)
  })
})

describe('Self-Care', () => {
  const { timed } = day({ kind: 'care' })

  it('has one appointment, never therapy', () => {
    expect(timed.filter((t) => t.place.kind === 'care')).toHaveLength(1)
    expect(timed.map((t) => t.place.category)).not.toContain('Mental Health, Therapy & Counseling')
    expect(visitKind('Mental Health, Therapy & Counseling', 'Health & Wellness')).toBe('service')
  })

  it('says Book Ahead on the plan, the calendar and the email, on that stop alone', async () => {
    expect(timed.filter((t) => t.help.includes('Book Ahead')).map((t) => t.place.kind)).toEqual(['care'])
    const ics = dayCalendar({ date: '2026-12-26', tz: 'America/New_York', timed, busy: [], site: 'https://theblacqlist.com', now: new Date('2026-12-20T14:00:00Z') })
    expect(ics.replace(/\r\n /g, '').match(/Book Ahead/g)).toHaveLength(1)
    const items = emailItems(timed, [])
    expect(items.filter((i) => 'bookAhead' in i && i.bookAhead)).toHaveLength(1)
    const footer = {
      switchLabel: 'Remind Me the Evening Before My Next Plan',
      unsubscribeUrl: 'https://app.example.test/email/unsubscribe/plan',
      manageUrl: 'https://app.example.test/account/notifications',
      postalAddress: '1 Example St, Atlanta, GA 30303',
    }
    const email = createElement(DayPlanEmail, { day: 'Sat, Dec 26', items, planUrl: 'https://app.example.test/account/plan', routes: [], footer })
    expect((await renderEmail(email)).match(/Book Ahead/g)).toHaveLength(1)
    expect((await renderEmail(email, { plainText: true })).match(/Book Ahead/gi)).toHaveLength(1)
  })

  it('Change on that stop offers other self-care places', () => {
    const at = timed.findIndex((t) => t.place.kind === 'care')
    const options = swapOptions(timed, at, city, 'drive')
    expect(options.length).toBeGreaterThan(0)
    expect(options.every((o) => o.place.kind === 'care')).toBe(true)
  })

  it('stays out of Quick Plan and every other kind', () => {
    const quick = buildDay(city, optsFor()({ kind: 'food' }))
    const byId = new Map(city.map((p) => [p.id, p]))
    expect(quick.stops.map((s) => byId.get(s.id)!.kind)).not.toContain('care')
    for (const c of CHOICES.filter((x) => x.kind !== 'care')) expect(day(c).timed.map((t) => t.place.kind)).not.toContain('care')
  })
})

describe('shows', () => {
  it('a venue with nothing listed says Check What\'s On; a listed show does not', () => {
    const w = { start: 1020, until: 1320, busy: [], mode: 'drive' as const }
    const bare = spot('Theater & Performing Arts', { id: 'stage' })
    const listed = { ...bare, id: 'listed', event: { starts: 1140, minutes: 120 } }
    const all = new Map([bare, listed].map((p) => [p.id, p]))
    expect(retime([{ id: 'stage', minutes: 120 }], all, w)[0]!.help).toEqual(["Check What's On"])
    expect(retime([{ id: 'listed', minutes: 120 }], all, w)[0]!.help).toEqual([])
  })
})

describe('Quick Plan and interests', () => {
  it('puts a place in a chosen interest ahead of a nearer one, behind a pick', () => {
    const near = spot('Museums & Galleries', { id: 'near', lat: 33.7501 })
    const match = spot('Museums & Galleries', { id: 'match', lat: 33.7601, match: true, pickWhy: 'Because You Chose Arts & Culture' })
    const pick = spot('Museums & Galleries', { id: 'pick', lat: 33.7601, source: 'pick' })
    const w = { start: 600, until: 720, busy: [], mode: 'drive' as const, origin, oneStop: true }
    expect(buildDay([near, match], w).stops[0]!.id).toBe('match')
    expect(buildDay([near, match, pick], w).stops[0]!.id).toBe('pick')
    expect(whyOf(match, { starts: 600 })).toBe('Because You Chose Arts & Culture')
    expect(whyOf(near, { starts: 600 })).toBe('Near Your Start')
  })

  it('reads the interest from the top-level category', () => {
    const row = (name: string, parent_id: string | null) => ({ categories: { name, parent_id } })
    const parents = new Map([['p1', 'Arts & Culture']])
    expect(interestOf(row('Museums & Galleries', 'p1'), parents, ['Arts & Culture'])).toBe('Arts & Culture')
    expect(interestOf(row('Arts & Culture', null), parents, ['Arts & Culture'])).toBe('Arts & Culture')
    expect(interestOf(row('Museums & Galleries', 'p1'), parents, ['Food & Dining'])).toBeNull()
    expect(interestOf({ categories: null }, parents, ['Arts & Culture'])).toBeNull()
  })

  it('keeps the nearest few of each sort past the nearest 60', () => {
    const row = (id: string, lat: number, name: string) =>
      ({ id, categories: { name, parent_id: null }, listing_details_business: { lat, lng: -84.39 } }) as unknown as ListingRow
    const meals = Array.from({ length: 70 }, (_, i) => row(`m${i}`, 33.75 + i * 0.0001, 'Restaurants'))
    const far = [row('museum', 33.8, 'Museums & Galleries')]
    const sort = (r: ListingRow) => r.categories!.name
    expect(nearestRows([...meals, ...far], origin).map((r) => r.id)).not.toContain('museum')
    const kept = nearestRows([...meals, ...far], origin, sort)
    expect(kept.map((r) => r.id)).toContain('museum')
    expect(kept).toHaveLength(61)
  })
})

describe('the card', () => {
  const card = (knows: boolean) =>
    renderToStaticMarkup(
      createElement(PlanYourDay, {
        card: {
          show: true,
          mode: 'start',
          chips: [{ date: '2026-12-26', label: 'This Saturday', heading: 'This Saturday, Dec 26' }],
          chosen: '2026-12-26',
          reminder: 'none',
          knows,
        },
      })
    )

  it('offers both ways on the chosen date', () => {
    const html = card(true)
    expect(html).toMatch(/href="\/account\/plan\?date=2026-12-26&amp;build=1"[^>]*>Quick Plan</)
    expect(html).toMatch(/href="\/account\/plan\?date=2026-12-26&amp;ask=1"[^>]*>Pick a Kind of Day</)
    expect(html).not.toContain('Plan This Day')
  })

  it('says what Quick Plan starts with, truthfully', () => {
    expect(card(true)).toContain('Quick Plan starts with your saves, picks and interests.')
    expect(card(false)).toContain('Quick Plan starts with places near you.')
  })
})

describe('the planner', () => {
  const base: DayPlannerProps = {
    date: '2026-12-26',
    today: '2026-12-23',
    now: 9 * 60,
    saved: false,
    start: 600,
    until: 1080,
    busy: [],
    mode: 'drive',
    stops: [],
    pool: city,
    origin,
    from: 'area',
    reminder: 'none',
    upcoming: [],
    build: false,
    asked: null,
    hoursChanged: null,
  }
  const render = (over: Partial<DayPlannerProps> = {}) => renderToStaticMarkup(createElement(DayPlanner, { ...base, ...over }))

  it('opens on the question with every kind, and the setup out of the way', () => {
    const html = render({ ask: true })
    expect(html).toContain('What Kind of Day Would You Like?')
    expect(html.match(/data-testid="plan-kind-choice"/g)).toHaveLength(8)
    expect(html).toContain('Quick Plan from What I Like')
    expect(html).toMatch(/<section aria-label="Your Day" hidden=""/)
    expect(html).not.toContain('data-testid="plan-build"')
    expect(html).not.toContain('data-testid="plan-stop"')
  })

  it('offers a quick plan, with the times in reach, when no kind can be filled', () => {
    const html = render({ ask: true, pool: [spot('Museums & Galleries')] })
    expect(html).toContain('data-testid="plan-kind-none"')
    expect(html).toContain('data-testid="plan-kind-quick"')
    expect(html).not.toMatch(/<section aria-label="Your Day" hidden=""/)
    // One main button: Quick Plan stands in for Build My Day here.
    expect(html).not.toContain('data-testid="plan-build"')
  })

  it('says a plan is already there first', () => {
    const html = render({ ask: true, saved: true, stops: [{ id: city[0]!.id, minutes: 60 }] })
    expect(html).toContain('You Have a Plan for')
    expect(html).not.toContain('data-testid="plan-ask"')
  })

  it('asks for an area before a kind when there is nothing to plan from', () => {
    const html = render({ ask: true, pool: [], origin: null, from: 'none' })
    expect(html).toContain('Add Your Area to Plan a Day')
    expect(html).not.toContain('data-testid="plan-ask"')
  })

  it('keeps Pick a Kind of Day beside Build My Day', () => {
    const html = render()
    expect(html).toContain('data-testid="plan-build"')
    expect(html).toContain('data-testid="plan-pick-kind"')
    expect(html).not.toContain('data-testid="plan-ask"')
  })
})
