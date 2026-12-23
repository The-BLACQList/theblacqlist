import {
  buildDay,
  retime,
  WINDOWS,
  type BuildOptions,
  type BuildResult,
  type DayShape,
  type DayWant,
  type PlannerPlace,
  type WindowKey,
} from '@/lib/account/dayPlanner'

// Ticket 476 (founder 12-23): Pick a Kind of Day. Two taps, the kind and the
// pace; no typing and no AI. Each kind says what the day leads with and what
// fills it, by the category the owner picked. Nothing here claims more than a
// listing says: no "romantic", no "open now", nothing about who is coming.

export type Pace = 'easy' | 'full'
export const PACES: readonly { key: Pace; label: string; sub: string }[] = [
  { key: 'easy', label: 'Easy', sub: 'Up to 3 Stops' },
  { key: 'full', label: 'Full', sub: 'Up to 6 Stops' },
]

export type DayKindKey = 'food' | 'shop' | 'art' | 'move' | 'slow' | 'night' | 'date' | 'care'
/** A date is by day or by night. */
export type Half = 'day' | 'night'

const h = (hour: number, minute = 0) => hour * 60 + minute
const inCategory =
  (...names: string[]) =>
  (p: PlannerPlace) =>
    names.includes(p.category ?? '')

const coffee: DayWant = { key: 'coffee', test: (p) => p.kind === 'coffee' }
/** Ice cream and desserts, or a bakery. */
const treat: DayWant = { key: 'treat', test: (p) => p.kind === 'treat' || p.category === 'Bakeries & Pastry Shops', from: h(12) }
/** After dinner. */
const nightcap: DayWant = { ...treat, from: h(18) }
const lunch: DayWant = { key: 'lunch', test: (p) => p.kind === 'meal', due: h(11), from: h(11, 30), until: h(14, 30) }
const dinner: DayWant = { key: 'dinner', test: (p) => p.kind === 'meal', due: h(16, 45), from: h(17), until: h(21) }
/** Sit-down restaurants, not food trucks. */
const table = inCategory('Restaurants')
const book: DayWant = { key: 'book', test: inCategory('Bookstores'), until: h(18) }
const museum: DayWant = { key: 'museum', test: inCategory('Museums & Galleries', 'Visual Art & Illustration'), until: h(16, 30) }
const culture: DayWant = { key: 'culture', test: (p) => p.kind === 'culture', until: h(16, 30) }
const shop: DayWant = { key: 'shop', test: (p) => p.kind === 'shop', until: h(18) }
/** A shop or a museum between other stops. */
const browse: DayWant = { key: 'browse', test: (p) => p.kind === 'shop' || p.kind === 'culture', until: h(16, 30), full: true }
const drinks: DayWant = { key: 'drinks', test: (p) => p.kind === 'drinks', from: h(18) }
const show: DayWant = { key: 'show', test: (p) => p.kind === 'show', from: h(12) }

const lead = (w: DayWant, more?: Partial<DayWant>): DayWant => ({ ...w, ...more, lead: true })

export interface DayKind {
  key: DayKindKey
  label: string
  /** What the day is, under its name. */
  sub: string
  window: WindowKey
  shape: DayShape
}

export const DAY_KINDS: readonly DayKind[] = [
  {
    key: 'food',
    label: 'Good Food',
    sub: 'Coffee, Lunch, Something Sweet',
    window: 'daytime',
    shape: { steps: [[lead(lunch), lead(dinner)], [lead(coffee, { until: h(11) })], [lead(treat)], [{ ...browse, max: 2 }]], between: true },
  },
  {
    key: 'shop',
    label: 'Shop Around',
    sub: 'Boutiques, Books, Gifts',
    window: 'daytime',
    shape: { steps: [[lunch, dinner], [lead(shop, { max: 4 })], [coffee]] },
  },
  {
    key: 'art',
    label: 'Art & Culture',
    sub: 'Museums, Galleries, Theater',
    window: 'daytime',
    shape: { steps: [[lunch, dinner], [lead(culture, { max: 3 })], [lead(show)], [book]] },
  },
  {
    key: 'move',
    label: 'Get Moving',
    sub: 'Fitness, Yoga, Dance',
    window: 'daytime',
    shape: {
      steps: [[lunch, dinner], [lead({ key: 'move', test: inCategory('Fitness Studios', 'Yoga & Pilates', 'Dance Studios') })], [coffee], [{ ...browse, max: 2 }]],
    },
  },
  {
    key: 'slow',
    label: 'Slow Day',
    sub: 'Coffee, a Bookstore, a Treat',
    window: 'daytime',
    shape: { steps: [[lunch, dinner], [lead(coffee)], [lead(book)], [lead(treat)], [browse]] },
  },
  {
    key: 'night',
    label: 'Night Out',
    sub: 'Dinner, Then Drinks or a Show',
    window: 'evening',
    shape: { steps: [[lead(dinner)], [lead(drinks), lead(show, { from: h(17) })], [nightcap]] },
  },
  {
    key: 'date',
    label: 'Date Day or Night',
    sub: 'Something to Do and a Good Table',
    window: 'evening',
    shape: { steps: [[lead(dinner, { test: table })], [lead(drinks), lead(show, { from: h(17) })], [nightcap]] },
  },
  {
    key: 'care',
    label: 'Self-Care',
    sub: 'Hair, Nails, Skin or Massage',
    window: 'daytime',
    shape: { steps: [[lunch, dinner], [lead({ key: 'care', test: (p) => p.kind === 'care' })], [coffee], [treat], [browse]] },
  },
]

/** A date by day: something to see and lunch, each stop a different sort of place. */
const DATE_DAY: DayShape = {
  steps: [[lead(lunch, { test: table })], [lead(museum), lead(book)], [coffee, treat]],
}

export interface Choice {
  kind: DayKindKey
  /** Only for a date. */
  half?: Half
}

const kindOf = (key: DayKindKey) => DAY_KINDS.find((k) => k.key === key)!

export function shapeOf(c: Choice): DayShape {
  return c.kind === 'date' && c.half === 'day' ? DATE_DAY : kindOf(c.kind).shape
}

/** The times this kind of day usually keeps. */
export function windowFor(c: Choice): { start: number; until: number } {
  const w = WINDOWS[c.kind === 'date' && c.half === 'day' ? 'daytime' : kindOf(c.kind).window]
  return { start: w.start, until: w.until }
}

/** "Good Food · Easy", "Date Night · Full": the start of the setup line. Without a pace, the name. */
export function choiceLabel(c: Choice, pace?: Pace): string {
  const name = c.kind === 'date' ? (c.half === 'day' ? 'Date Day' : 'Date Night') : kindOf(c.kind).label
  return pace ? `${name} · ${PACES.find((p) => p.key === pace)!.label}` : name
}

/** A date keeps to sit-down restaurants, in Change too. */
export function keepsTo(c: Choice | null, p: PlannerPlace): boolean {
  return c?.kind !== 'date' || p.category !== 'Food Trucks'
}

export function buildKind(pool: readonly PlannerPlace[], c: Choice, pace: Pace, opts: BuildOptions): BuildResult {
  return buildDay(pool, { ...opts, prefer: [], shape: shapeOf(c), pace })
}

export interface OfferedKind extends DayKind {
  /** For a date, the halves the area can fill; Night first. Empty for the rest. */
  halves: Half[]
}

/**
 * The kinds this area can really fill on this date: the builder itself makes
 * at least 2 stops at either pace, one of them what the day is about.
 * `optsFor` gives the schedule for a kind (its own times, or the member's).
 */
export function kindsFor(pool: readonly PlannerPlace[], optsFor: (c: Choice) => BuildOptions): OfferedKind[] {
  const places = new Map(pool.map((p) => [p.id, p]))
  const fills = (c: Choice) =>
    PACES.every(({ key }) => {
      const opts = { ...optsFor(c), oneStop: false }
      if (opts.until <= opts.start) return false
      const built = buildKind(pool, c, key, opts)
      const stops = retime(built.stops, places, opts)
      // A date says "a Good Table", so it's offered only with one.
      return (built.leads ?? 0) > 0 && stops.length >= 2 && (c.kind !== 'date' || stops.some((s) => table(s.place)))
    })
  return DAY_KINDS.flatMap((k): OfferedKind[] => {
    if (k.key !== 'date') return fills({ kind: k.key }) ? [{ ...k, halves: [] }] : []
    const halves = (['night', 'day'] as const).filter((half) => fills({ kind: 'date', half }))
    return halves.length ? [{ ...k, halves }] : []
  })
}
