// =============================================================================
// Ticket 409 (My Account round 3, members C): the pure parts of the member page.
//   * nextDrop: the next Thursday the finds turn over, in the member's zone (G0)
//   * memberNote: the greeting's one line from their own data, never "0 New"
//   * accountRows: Your Account as rows, replacing the round 2 tiles
//   * onePhotoEach: each photo shows once per page (R06)
//   * findFact: one fact per find, from the place's own city (E1)
// =============================================================================

import { formatDollars } from '@/lib/spend/personal-spend'

const FALLBACK_TZ = 'America/New_York'

function cleanTz(tz: string | null | undefined): string {
  if (!tz) return FALLBACK_TZ
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return tz
  } catch {
    return FALLBACK_TZ
  }
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/**
 * The next pick week starts at midnight going into Thursday, local (386). On a
 * Thursday the next one is a week away. "Dec 24".
 */
export function nextDrop(now: Date, timezone: string | null | undefined): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: cleanTz(timezone),
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const weekday = WEEKDAYS.indexOf(get('weekday'))
  const days = (4 - weekday + 7) % 7 || 7
  const at = new Date(Date.UTC(Number(get('year')), Number(get('month')) - 1, Number(get('day')) + days, 12))
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(at)
}

/** "New on Thursdays. Next on Dec 24." */
export function dropLine(now: Date, timezone: string | null | undefined): string {
  return `New on Thursdays. Next on ${nextDrop(now, timezone)}.`
}

/**
 * The greeting's one line: what is new from their places, then when the finds
 * refresh. With no news it never says "0 New"; it names the finds instead.
 */
export function memberNote({ updated, finds }: { updated: number; finds: number }): string {
  const lead =
    updated > 0
      ? `${updated} New From Your Places`
      : finds > 0
        ? `${finds} ${finds === 1 ? 'Find' : 'Finds'} for You This Week`
        : null
  return [lead, 'Finds Refresh Thursday.'].filter(Boolean).join(' · ')
}

/**
 * One fact for a find: the place's own city, else its category (E1: never a
 * fixed city). Out of town it names the state too, "Washington, DC" (473).
 */
export function findFact(p: {
  cityName: string | null
  categoryName: string | null
  stateCode?: string | null
  away?: boolean
}): string | undefined {
  if (p.cityName && p.away && p.stateCode) return `${p.cityName}, ${p.stateCode}`
  return p.cityName ?? p.categoryName ?? undefined
}

/** A text card's one line (474): what it is and where. "Restaurants · Atlanta". */
export function whatAndWhere(p: Parameters<typeof findFact>[0]): string | undefined {
  const where = p.cityName ? findFact(p) : null
  return [p.categoryName, where].filter(Boolean).join(' · ') || undefined
}

/**
 * R06: a photo shows once per page. Call it for each block in page order with
 * one shared `seen`; a repeat loses its photo, so it renders set in type.
 */
export function onePhotoEach<T extends { imageSrc: string | null }>(items: readonly T[], seen: Set<string>): T[] {
  return items.map((item) => {
    if (!item.imageSrc) return item
    if (seen.has(item.imageSrc)) return { ...item, imageSrc: null }
    seen.add(item.imageSrc)
    return item
  })
}

export interface AccountRow {
  href: string
  title: string
  /** A count or a status. "None Yet" where empty. */
  meta: string
  strong?: boolean
}

export interface AccountRowInput {
  savedCount: number
  reviewsCount: number
  collectiveSoon: boolean
  /** null when the receipts read failed. */
  receipts: { count: number; pending: number; totalCents: number } | null
  /** Their newest claim, or null. */
  claim: { pending: boolean; status: string } | null
  /** Owners (412): how many pages they run. Business Home leads the rows. */
  pages?: number
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Your Account: (Business Home), Saved Places, Reviews, Receipts, (Claims), Settings. */
export function accountRows(i: AccountRowInput): AccountRow[] {
  const r = i.receipts
  const rows: AccountRow[] = [
    ...(i.pages ? [{ href: '/dashboard', title: 'Business Home', meta: count(i.pages, 'Page', 'Pages') }] : []),
    { href: '/account/saved', title: 'Saved Places', meta: i.savedCount ? count(i.savedCount, 'Place', 'Places') : 'None Yet' },
    { href: '/account/reviews', title: 'Reviews', meta: i.reviewsCount ? `${i.reviewsCount} Published` : 'None Yet' },
    {
      href: '/account/receipts',
      title: 'Receipts',
      meta: i.collectiveSoon
        ? 'Opening Soon'
        : r && r.pending > 0
          ? `${r.pending} Pending`
          : r && r.count > 0
            ? r.totalCents > 0
              ? `${count(r.count, 'Receipt', 'Receipts')} · ${formatDollars(r.totalCents)}`
              : count(r.count, 'Receipt', 'Receipts')
            : r
              ? 'None Yet'
              : '',
      strong: !i.collectiveSoon && Boolean(r && r.pending > 0),
    },
  ]
  if (i.claim) {
    rows.push({ href: '/account/claims', title: 'Claims', meta: i.claim.pending ? '1 Pending' : titleWord(i.claim.status), strong: i.claim.pending })
  }
  rows.push({ href: '/account/settings', title: 'Settings', meta: 'Email, City, Alerts' })
  return rows
}

function titleWord(s: string): string {
  return s.replace(/(^|[\s_-])([a-z])/g, (_m, sep: string, c: string) => `${sep === '_' ? ' ' : sep}${c.toUpperCase()}`)
}

/** Rows beside the hero: up to three, then the end card. */
export const SIDE_ROWS = 3

export interface SideItem {
  key: string
  /** "New Post", "Sat", "New Here". */
  label: string
  title: string
  /** The place, under the title. */
  place: string
  href: string
  imageSrc: string | null
}

export interface SidePlan {
  kind: 'places' | 'week' | 'none'
  title: string
  items: SideItem[]
  /** The end card's link. */
  more: { href: string; label: string }
}

/**
 * Beside Found for You: Your Places, Updated when a saved place has news. With
 * no news, members get the find at full width, because This Week Near You has
 * its own spot lower down (474). Owners have no such section, so for them
 * (`weekBeside`) the week goes here when it has cards and they have a home place.
 */
export function sidePlan(input: {
  news: readonly SideItem[]
  week: readonly SideItem[]
  hasPlace: boolean
  city: { name: string; slug: string } | null
  weekBeside?: boolean
}): SidePlan {
  if (input.news.length > 0) {
    return {
      kind: 'places',
      title: 'Your Places, Updated',
      items: input.news.slice(0, SIDE_ROWS),
      more: { href: '/account/saved', label: 'All Saved Places' },
    }
  }
  if (input.weekBeside && input.week.length > 0 && input.hasPlace) {
    return {
      kind: 'week',
      title: 'This Week Near You',
      items: input.week.slice(0, SIDE_ROWS),
      more: input.city ? { href: `/${input.city.slug}`, label: `All of ${input.city.name}` } : { href: '/discover', label: 'Discover More' },
    }
  }
  return { kind: 'none', title: '', items: [], more: { href: '/discover', label: 'Discover More' } }
}

// ---------------------------------------------------------------------------
// Ticket 410: a new member's first visit (no home place, no saves).
// ---------------------------------------------------------------------------

/** No home place picked and nothing saved: the first-visit page, until a city is saved. */
export function isNewMember({ hasPlace, savedCount }: { hasPlace: boolean; savedCount: number }): boolean {
  return !hasPlace && savedCount === 0
}

/** "Welcome, Ana." */
export function welcomeLine(name: string | null): string {
  const first = name?.trim()
  return first ? `Welcome, ${first}.` : 'Welcome.'
}

/** How many places A Few Places to Start shows. */
export const START_PLACES = 4

/**
 * The location_type values that reach anyone, wherever they live (as 403
 * reads them): Online Only and Ships Nationwide. A storefront that also sells
 * online (hybrid) has a city on its card, so it waits for theirs.
 */
export const SHIPS_ANYWHERE = ['virtual', 'national'] as const

export interface StartPlace {
  listingId: string
  name: string
  href: string
  imageSrc: string | null
  categoryId: string | null
  categoryName: string | null
  /** "Online Only" or "Ships Nationwide": how they get it, never a city (R04/R05). */
  how: string
}

/** The one fact on a start card: how they get it, and what it is. No place names. */
export function startFact(p: Pick<StartPlace, 'how' | 'categoryName'>): string {
  return [p.how, p.categoryName].filter(Boolean).join(' · ')
}

/**
 * Four start places from the most-saved list: one per category first, so the
 * row is not four candle shops, then the rest in order. Places with a photo
 * lead within that, since a first visit shows the site at its best.
 */
export function chooseStartPlaces(rows: readonly StartPlace[], n = START_PLACES): StartPlace[] {
  const ordered = [...rows.filter((r) => r.imageSrc), ...rows.filter((r) => !r.imageSrc)]
  const seenCats = new Set<string>()
  const first: StartPlace[] = []
  const rest: StartPlace[] = []
  for (const r of ordered) {
    const cat = r.categoryId ?? `none:${r.listingId}`
    if (seenCats.has(cat)) rest.push(r)
    else {
      seenCats.add(cat)
      first.push(r)
    }
  }
  return [...first, ...rest].slice(0, n)
}
