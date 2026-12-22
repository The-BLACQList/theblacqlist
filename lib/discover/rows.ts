// =============================================================================
// Personalized Discover (ticket 442): which rows a person gets above All
// Businesses, and why each place is in them.
//
//   For You            once they have an interest or a save
//   More Like {place}  their newest save with at least three matches
//   New in {City}      published in the last 30 days
//   In {City}
//
// The Creators tab has one row of its own, Creators in {City} (446).
//
// Two rows, and a third on desktop when New in {City} isn't already one of
// them. A row has three or four places. Under three, For You widens to places
// that sell online and any other row is left out. A place shows once across
// the rows, and a place they saved doesn't show at all. Nothing here can see
// a plan, a Featured week or a Sponsored slot, so none of them can matter.
//
// The reads are rowsData.ts; everything here is pure. The same person gets the
// same rows all day.
// =============================================================================

import { reasonText, weekOrder } from '@/lib/account/picks'
import { seededIndex } from '@/lib/account/yourWeek'

/** A row with fewer places than this isn't a row. */
export const ROW_MIN = 3
/** Four fill the desktop width, and a phone scrolls to them. */
export const ROW_MAX = 4
/** New means published in this many days. */
export const NEW_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

/** All a place needs to be put in a row. Its card is loaded afterwards. */
export interface RowCandidate {
  listingId: string
  categoryId: string | null
  /** ISO time. */
  publishedAt: string | null
}

export interface RowCategory {
  id: string
  slug: string
  parent_id: string | null
}

/** A place they saved, newest first in the list. */
export interface RowSave {
  listingId: string
  name: string
  categoryId: string | null
}

export interface RowInterest {
  label: string
  categoryIds: ReadonlySet<string>
}

export interface RowsInput {
  /** The person and the day: the same seed gives the same rows. */
  seed: string
  now: Date
  /** `name` is how the page writes it: "Washington, DC". */
  city: { name: string; slug: string } | null
  /** Every place they saved, so none of them shows. */
  savedIds: ReadonlySet<string>
  /** Their newest saves, newest first. */
  saves: readonly RowSave[]
  /** In the order they were picked. */
  interests: readonly RowInterest[]
  categories: readonly RowCategory[]
  /** Places in their city. */
  inCity: readonly RowCandidate[]
  /** Places anywhere that sell online. */
  online: readonly RowCandidate[]
}

export type RowKind = 'forYou' | 'moreLike' | 'new' | 'city' | 'creators'
export type RowReasonKind = 'interest' | 'saved' | 'new' | 'online'

export interface RowPlace {
  listingId: string
  /** On every For You card. The other rows say why in their heading. */
  reason: { kind: RowReasonKind; text: string } | null
}

export interface DiscoverRow {
  kind: RowKind
  heading: string
  /** The short line under the heading, when it helps. */
  line: string | null
  /** A real page with more of the same, or null. */
  seeAllHref: string | null
  /** The third row, which a phone leaves out. */
  desktopOnly: boolean
  places: RowPlace[]
}

type Item = { listingId: string; reason: RowPlace['reason'] }

const plain = (c: RowCandidate): Item => ({ listingId: c.listingId, reason: null })

/** Published in the last 30 days, and not a date still to come. */
export function isNewPlace(publishedAt: string | null, now: Date): boolean {
  if (!publishedAt) return false
  const age = now.getTime() - Date.parse(publishedAt)
  return age >= 0 && age <= NEW_DAYS * DAY_MS
}

/** Newest first. The id settles a tie, so a batch published together keeps one order. */
function newestFirst(items: readonly RowCandidate[]): RowCandidate[] {
  return [...items].sort(
    (a, b) =>
      Date.parse(b.publishedAt ?? '') - Date.parse(a.publishedAt ?? '') || a.listingId.localeCompare(b.listingId)
  )
}

interface MoreLike {
  save: RowSave
  slug: string
  items: Item[]
}

/**
 * The newest save with at least three matches. A place in the same category is
 * the closest match, then one in the group above it; their city first in each.
 */
function moreLike(input: RowsInput, skip: ReadonlySet<string>): MoreLike | null {
  const byId = new Map(input.categories.map((c) => [c.id, c]))
  for (const save of input.saves) {
    const own = save.categoryId ? byId.get(save.categoryId) : undefined
    if (!own) continue
    const groupId = own.parent_id ?? own.id
    const inGroup = (id: string | null) => !!id && (id === groupId || byId.get(id)?.parent_id === groupId)
    const seen = new Set(skip)
    const take = (list: readonly RowCandidate[], same: boolean, from: string) =>
      weekOrder(
        list.filter((p) => (same ? p.categoryId === own.id : p.categoryId !== own.id && inGroup(p.categoryId))),
        `${input.seed}:like:${save.listingId}:${from}`
      ).filter((p) => (seen.has(p.listingId) ? false : (seen.add(p.listingId), true)))
    const close = [...take(input.inCity, true, 'city'), ...take(input.online, true, 'online')]
    const all = [...close, ...take(input.inCity, false, 'city'), ...take(input.online, false, 'online')]
    if (all.length < ROW_MIN) continue
    // See All opens the category, or its group when the row had to reach for it.
    const group = byId.get(groupId)
    return {
      save,
      slug: close.length >= ROW_MIN || !group ? own.slug : group.slug,
      items: all.slice(0, ROW_MAX).map(plain),
    }
  }
  return null
}

/** One thing we know about them, with the places it brings. */
interface Source {
  key: string
  items: Item[]
}

/** Sources take turns, each giving its next place that isn't used, up to `cap` each. */
function takeTurns(sources: readonly Source[], into: Item[], used: Set<string>, counts: Map<string, number>, cap: number) {
  let moved = true
  while (moved && into.length < ROW_MAX) {
    moved = false
    for (const s of sources) {
      if (into.length >= ROW_MAX) return
      if ((counts.get(s.key) ?? 0) >= cap) continue
      const next = s.items.find((i) => !used.has(i.listingId))
      if (!next) continue
      used.add(next.listingId)
      into.push(next)
      counts.set(s.key, (counts.get(s.key) ?? 0) + 1)
      moved = true
    }
  }
}

/**
 * For You: like a place they saved, then each interest, then new in their
 * city, in turns. Their city first. Under three, places that sell online and
 * fit what they like fill it. New places alone never make a For You row: they
 * have a row of their own.
 */
function forYou(input: RowsInput, skip: ReadonlySet<string>, anchorId: string | null): Item[] {
  // With more interests than places, a new day starts from a different one.
  const start = input.interests.length >= ROW_MAX ? seededIndex(`${input.seed}:start`, input.interests.length) : 0
  const interests = [...input.interests.slice(start), ...input.interests.slice(0, start)]
  const sources = (pool: readonly RowCandidate[], online: boolean): Source[] => {
    const say = (kind: 'saved' | 'interest', subject: string): RowPlace['reason'] =>
      online ? { kind: 'online', text: 'Available Online' } : { kind, text: reasonText(kind, subject) }
    const from = (key: string, fits: (c: RowCandidate) => boolean, reason: RowPlace['reason']): Source => ({
      key,
      items: weekOrder(pool.filter(fits), `${input.seed}:you:${key}`).map((c) => ({ listingId: c.listingId, reason })),
    })
    // All the saves share one turn, newest first, so interests aren't crowded out.
    const saved = input.saves
      .filter((s) => s.categoryId && s.listingId !== anchorId)
      .flatMap((s) => from(`saved:${s.listingId}`, (c) => c.categoryId === s.categoryId, say('saved', s.name)).items)
    return [
      { key: 'saved', items: saved },
      ...interests.map((i) =>
        from(`interest:${i.label}`, (c) => !!c.categoryId && i.categoryIds.has(c.categoryId), say('interest', i.label))
      ),
    ]
  }

  const used = new Set(skip)
  const out: Item[] = []
  const counts = new Map<string, number>()
  const near = sources(input.inCity, false)
  const fresh: Source = {
    key: 'new',
    items: newestFirst(input.inCity.filter((c) => isNewPlace(c.publishedAt, input.now))).map((c) => ({
      listingId: c.listingId,
      reason: { kind: 'new' as const, text: 'Just Added' },
    })),
  }
  takeTurns([...near, fresh], out, used, counts, ROW_MAX / 2)
  // Half the row from one reason is the limit only while the others have places.
  takeTurns(near, out, used, counts, ROW_MAX)
  if (out.length < ROW_MIN) takeTurns(sources(input.online, true), out, used, new Map(), ROW_MAX)
  return out.length >= ROW_MIN && out.some((i) => i.reason?.kind !== 'new') ? out : []
}

/** The rows for one person, in order. Pure; the same input gives the same rows. */
export function composeRows(input: RowsInput): DiscoverRow[] {
  const { city } = input
  const personal = input.interests.length > 0 || input.saves.length > 0

  const newPlaces = (skip: ReadonlySet<string>): Item[] =>
    newestFirst(input.inCity.filter((c) => isNewPlace(c.publishedAt, input.now) && !skip.has(c.listingId)))
      .slice(0, ROW_MAX)
      .map(plain)
  const cityPlaces = (skip: ReadonlySet<string>): Item[] =>
    weekOrder(input.inCity, `${input.seed}:city`)
      .filter((c) => !skip.has(c.listingId))
      .slice(0, ROW_MAX)
      .map(plain)
  const plus = (skip: ReadonlySet<string>, items: readonly Item[]) => new Set([...skip, ...items.map((i) => i.listingId)])
  const row = (kind: RowKind, items: Item[], more: MoreLike | null, desktopOnly = false): DiscoverRow => ({
    kind,
    desktopOnly,
    places: items,
    ...words(kind, city, more),
  })

  if (!personal) {
    if (!city) return []
    // The new places are set aside first: the rest of the city can fill In {City}.
    const fresh = newPlaces(input.savedIds)
    const hasNew = fresh.length >= ROW_MIN
    const around = cityPlaces(hasNew ? plus(input.savedIds, fresh) : input.savedIds)
    return [
      ...(around.length >= ROW_MIN ? [row('city', around, null)] : []),
      ...(hasNew ? [row('new', fresh, null)] : []),
    ]
  }

  // The rows under For You pick first, so For You can't empty them. If that
  // leaves For You short, it gets those places back: it is the row that leads.
  let like = moreLike(input, input.savedIds)
  const fresh = newPlaces(plus(input.savedIds, like?.items ?? []))
  const likeIds = plus(input.savedIds, like?.items ?? [])
  let you: Item[] = []
  const tries: [ReadonlySet<string>, string | null][] = [
    ...(fresh.length >= ROW_MIN ? [[plus(likeIds, fresh), like?.save.listingId ?? null] as [Set<string>, string | null]] : []),
    [likeIds, like?.save.listingId ?? null],
    [input.savedIds, null],
  ]
  for (const [skip, anchor] of tries) {
    you = forYou(input, skip, anchor)
    if (you.length > 0) break
  }

  let used = plus(input.savedIds, you)
  if (like?.items.some((i) => used.has(i.listingId))) like = moreLike(input, used)
  const rows: DiscoverRow[] = []
  if (you.length > 0) rows.push(row('forYou', you, null))
  if (like) {
    rows.push(row('moreLike', like.items, like))
    used = plus(used, like.items)
  }

  const newest = newPlaces(used)
  if (city && newest.length >= ROW_MIN) {
    rows.push(row('new', newest, null, rows.length >= 2))
    used = plus(used, newest)
  }
  if (city && rows.length < 2) {
    const around = cityPlaces(used)
    if (around.length >= ROW_MIN) rows.push(row('city', around, null))
  }
  return rows
}

/**
 * The Creators tab's one row (ticket 446), or null with fewer than three. No
 * reasons: that tab doesn't use interests or saves, except to leave out the
 * creators they already saved.
 */
export function composeCreatorsRow(input: {
  seed: string
  city: { name: string; slug: string }
  savedIds: ReadonlySet<string>
  creators: readonly RowCandidate[]
}): DiscoverRow | null {
  const items = weekOrder(
    input.creators.filter((c) => !input.savedIds.has(c.listingId)),
    `${input.seed}:creators`
  )
    .slice(0, ROW_MAX)
    .map(plain)
  if (items.length < ROW_MIN) return null
  return { kind: 'creators', desktopOnly: false, places: items, ...words('creators', input.city, null) }
}

function words(
  kind: RowKind,
  city: RowsInput['city'],
  more: MoreLike | null
): Pick<DiscoverRow, 'heading' | 'line' | 'seeAllHref'> {
  switch (kind) {
    case 'forYou':
      return { heading: 'For You', line: 'From your city, interests and saves', seeAllHref: null }
    case 'moreLike':
      return {
        heading: `More Like ${more?.save.name}`,
        line: 'Because you saved it',
        seeAllHref: `/discover?category=${more?.slug}`,
      }
    case 'new':
      return {
        heading: `New in ${city?.name}`,
        line: 'Added in the last 30 days',
        seeAllHref: `/discover/${city?.slug}?sort=newest`,
      }
    case 'city':
      return { heading: `In ${city?.name}`, line: null, seeAllHref: `/discover/${city?.slug}` }
    case 'creators':
      return {
        heading: `Creators in ${city?.name}`,
        line: null,
        seeAllHref: `/discover/${city?.slug}?tab=creators`,
      }
  }
}
