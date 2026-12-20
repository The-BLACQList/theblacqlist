import 'server-only'

import { memberHome, memberSavedIds, memberTimezone } from '@/lib/account/memberReads'
import type { Pick } from '@/lib/account/picks'
import { saturdayHours, saturdayOf, type ReminderState } from '@/lib/account/saturday'
import {
  DEFAULT_START,
  canBuild,
  clampMinutes,
  composeSaturdayCard,
  fromHHMM,
  hoursMinutes,
  restore,
  retime,
  visitKind,
  type PlaceSource,
  type PlanStop,
  type PlannerPlace,
  type SaturdayCard,
  type TravelMode,
} from '@/lib/account/saturdayPlanner'
import { localMidnight } from '@/lib/account/yourWeek'
import { isFeatureEnabled } from '@/lib/env'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { parseWeeklyHours } from '@/lib/listings/hours'
import { HOURS_OVERRIDE_COLUMNS, toHoursOverrides } from '@/lib/listings/hoursOverrides'
import { buildEntityUrl } from '@/lib/listings/url'
import { distanceMiles, radiusBounds, type LatLng } from '@/lib/map/distance'
import { localClock } from '@/lib/notify/clock'
import { cleanTimezone, FALLBACK_TIMEZONE } from '@/lib/notify/timezone'
import type { createClient } from '@/lib/supabase/server'

// Ticket 414 rework (founder 12-20): the reads for the Saturday planner. The
// member's own session reads their own saturday_plans row (RLS) and public
// listing data. The pool Build My Day draws from:
//   saves (newest 30), this week's picks, places within 10 miles of home
//   (nearest 60), and events that Saturday (home city, or saved).
// Every read fails quiet, a missing table included: the card is then not
// shown, and the rest of the page is untouched.

type Client = Awaited<ReturnType<typeof createClient>>

/** Saved places looked at, newest first. */
const SAVED_READ = 30
/** Places near home: within this many miles, the nearest this many. */
export const NEARBY_MILES = 10
export const NEARBY_KEEP = 60
/** Places read from the box around home before the nearest are kept. */
const NEARBY_READ = 250
const EVENTS_READ = 40
/** An event with no end listed is planned as two hours. */
const EVENT_MINUTES = 120
/** Places you go to. Online and come-to-you businesses have no door to plan a Saturday around. */
const VISIT_TYPES = ['physical', 'hybrid']

type Details = {
  hours: unknown
  lat: number | null
  lng: number | null
  address_line_1: string | null
  city_text: string | null
  state: string | null
  zip: string | null
}

export interface ListingRow {
  id: string
  name: string
  slug: string
  entity_type: string
  cover_image_path: string | null
  location_type: string | null
  categories: { name: string; parent_id: string | null } | null
  cities: { name: string; slug: string } | null
  listing_details_business: Details | Details[] | null
}

const DETAILS = 'hours, lat, lng, address_line_1, city_text, state, zip'
const LISTING_COLS = `id, name, slug, entity_type, cover_image_path, location_type, categories!listings_category_id_fkey(name, parent_id), cities!listings_city_id_fkey(name, slug), listing_details_business(${DETAILS})`
const NEARBY_COLS = LISTING_COLS.replace('listing_details_business(', 'listing_details_business!inner(')

export interface EventRow {
  listing_id: string
  starts_at: string
  ends_at: string | null
  venue_name: string | null
  venue_address: string | null
  listings: {
    id: string
    name: string
    slug: string
    entity_type: string
    cover_image_path: string | null
    cities: { name: string; slug: string } | null
  } | null
}

const EVENT_COLS =
  'listing_id, starts_at, ends_at, venue_name, venue_address, listings!listing_details_event_listing_id_fkey!inner(id, name, slug, entity_type, cover_image_path, cities!listings_city_id_fkey(name, slug))'

/** A saved day: status, start, travel mode and the stops as kept. */
export interface SaturdayRow {
  status: 'planned' | 'skipped'
  start: number
  mode: TravelMode
  stops: { id: string; starts: number; minutes: number; kind: 'place' | 'event' }[]
}

/** Everything the planner page needs for one member's Saturday. */
export interface SaturdayDay {
  saturday: string
  timezone: string
  status: 'none' | 'planned' | 'skipped'
  start: number
  mode: TravelMode
  /** The saved day, back as stops (gone places dropped). Empty with no plan. */
  stops: PlanStop[]
  pool: PlannerPlace[]
  /** Home, for the first stop's distance. Null when unknown. */
  origin: LatLng | null
  reminder: ReminderState
}

function detailsOf(row: ListingRow): Details | null {
  const d = row.listing_details_business
  return (Array.isArray(d) ? d[0] : d) ?? null
}

/** Minutes from midnight of an instant, in the zone. */
export function minutesOfDay(at: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(at)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0)
  return (get('hour') % 24) * 60 + get('minute')
}

/** A saturday_plans row as the app reads it; null when it isn't one. */
export function parsePlanRow(data: unknown): SaturdayRow | null {
  const row = (data ?? {}) as { status?: unknown; start_time?: unknown; travel_mode?: unknown; stops?: unknown }
  if (row.status !== 'planned' && row.status !== 'skipped') return null
  const stops = (Array.isArray(row.stops) ? row.stops : []).flatMap((s: unknown) => {
    const v = (s ?? {}) as { listing_id?: unknown; starts?: unknown; minutes?: unknown; kind?: unknown }
    const starts = fromHHMM(v.starts)
    if (typeof v.listing_id !== 'string' || starts === null || typeof v.minutes !== 'number') return []
    return [{ id: v.listing_id, starts, minutes: clampMinutes(v.minutes), kind: v.kind === 'event' ? ('event' as const) : ('place' as const) }]
  })
  return {
    status: row.status,
    start: fromHHMM(row.start_time) ?? DEFAULT_START,
    mode: row.travel_mode === 'walk' ? 'walk' : 'drive',
    stops,
  }
}

/** The member's row for that Saturday. Undefined when the read failed (table missing, say). */
export async function readPlan(supabase: Client, userId: string, saturday: string): Promise<SaturdayRow | null | undefined> {
  const { data, error } = await supabase
    .from('saturday_plans' as never)
    .select('status, start_time, travel_mode, stops')
    .eq('user_id', userId)
    .eq('saturday', saturday)
    .maybeSingle()
  if (error) return undefined
  if (!data) return null
  return parsePlanRow(data)
}

/** The Friday reminder line: only when alerts are on sitewide, and not on the Saturday itself. */
async function readReminder(supabase: Client, userId: string, now: Date, timezone: string | null): Promise<ReminderState> {
  if (!isFeatureEnabled('habits')) return 'none'
  if (localClock(now, timezone).weekday === 6) return 'none'
  const { data, error } = await supabase
    .from('notification_prefs')
    .select('saturday_plan' as never)
    .eq('user_id', userId)
    .maybeSingle()
  if (error) return 'none'
  return (data as unknown as { saturday_plan?: boolean } | null)?.saturday_plan === true ? 'on' : 'off'
}

/** Home: the member's place, else their home city's centre. */
async function readHomePoint(supabase: Client, userId: string, cityId: string | null): Promise<LatLng | null> {
  const { data: profile } = await supabase.from('profiles').select('home_place_geoid').eq('id', userId).maybeSingle()
  const geoid = (profile as { home_place_geoid?: string | null } | null)?.home_place_geoid
  if (geoid) {
    const { data } = await supabase.from('us_places').select('lat, lng').eq('geoid', geoid).maybeSingle()
    if (data && typeof data.lat === 'number' && typeof data.lng === 'number') return { lat: data.lat, lng: data.lng }
  }
  if (!cityId) return null
  const { data } = await supabase.from('cities').select('latitude, longitude').eq('id', cityId).maybeSingle()
  return data && typeof data.latitude === 'number' && typeof data.longitude === 'number'
    ? { lat: data.latitude, lng: data.longitude }
    : null
}

/** Top-level category names by id, for a place's kind. */
async function readParents(supabase: Client): Promise<Map<string, string>> {
  const { data, error } = await supabase.from('categories').select('id, name').is('parent_id', null)
  if (error) return new Map()
  return new Map((data ?? []).map((c) => [c.id, c.name]))
}

async function readOverrides(supabase: Client, ids: string[], saturday: string): Promise<Map<string, unknown>> {
  if (ids.length === 0) return new Map()
  const { data, error } = await supabase
    .from('listing_hours_overrides')
    .select(`listing_id, ${HOURS_OVERRIDE_COLUMNS}` as never)
    .in('listing_id', ids)
    .eq('date', saturday)
  if (error) return new Map()
  return new Map(((data ?? []) as unknown as { listing_id: string }[]).map((o) => [o.listing_id, o]))
}

async function readListings(supabase: Client, ids: string[]): Promise<ListingRow[]> {
  if (ids.length === 0) return []
  const { data, error } = await supabase
    .from('listings')
    .select(LISTING_COLS as never)
    .in('id', ids)
    .eq('status', 'published')
    .is('deleted_at', null)
    .not('entity_type', 'in', '(job,event)')
    .in('location_type', VISIT_TYPES)
  if (error) return []
  return (data ?? []) as unknown as ListingRow[]
}

/** Places to go within NEARBY_MILES of home, nearest first. */
async function readNearby(supabase: Client, home: LatLng): Promise<ListingRow[]> {
  const [[west, south], [east, north]] = radiusBounds(home, NEARBY_MILES)
  const { data, error } = await supabase
    .from('listings')
    .select(NEARBY_COLS as never)
    .eq('status', 'published')
    .is('deleted_at', null)
    .not('entity_type', 'in', '(job,event)')
    .in('location_type', VISIT_TYPES)
    .gte('listing_details_business.lat', south)
    .lte('listing_details_business.lat', north)
    .gte('listing_details_business.lng', west)
    .lte('listing_details_business.lng', east)
    .limit(NEARBY_READ)
  if (error) return []
  return nearestRows((data ?? []) as unknown as ListingRow[], home)
}

/**
 * Where to look for places nearby when the member has no home place or city:
 * the first of their own places (saved, then picks, then the plan) on the map.
 */
export function anchorPoint(rows: readonly ListingRow[], order: readonly string[]): LatLng | null {
  const byId = new Map(rows.map((r) => [r.id, r]))
  for (const id of order) {
    const d = byId.get(id) ? detailsOf(byId.get(id)!) : null
    if (d && typeof d.lat === 'number' && typeof d.lng === 'number') return { lat: d.lat, lng: d.lng }
  }
  return null
}

/** The rows within NEARBY_MILES of home, nearest first, NEARBY_KEEP at most. */
export function nearestRows(rows: readonly ListingRow[], home: LatLng): ListingRow[] {
  return rows
    .map((row) => {
      const d = detailsOf(row)
      const miles = d && typeof d.lat === 'number' && typeof d.lng === 'number' ? distanceMiles(home, { lat: d.lat, lng: d.lng }) : Infinity
      return { row, miles }
    })
    .filter((x) => x.miles <= NEARBY_MILES)
    .sort((a, b) => a.miles - b.miles)
    .slice(0, NEARBY_KEEP)
    .map((x) => x.row)
}

/** Events that Saturday: in the home city, plus any of `ids` (saved, or in the plan). */
async function readEvents(
  supabase: Client,
  opts: { cityId: string | null; ids: string[]; from: string; until: string }
): Promise<EventRow[]> {
  const base = () =>
    supabase
      .from('listing_details_event')
      .select(EVENT_COLS as never)
      .gte('starts_at', opts.from)
      .lt('starts_at', opts.until)
      .eq('listings.status', 'published')
      .is('listings.deleted_at', null)
  const [city, byId] = await Promise.all([
    opts.cityId ? base().eq('listings.city_id', opts.cityId).order('starts_at').limit(EVENTS_READ) : null,
    opts.ids.length ? base().in('listing_id', opts.ids).limit(EVENTS_READ) : null,
  ])
  const rows = [
    ...((city && !city.error ? city.data : null) ?? []),
    ...((byId && !byId.error ? byId.data : null) ?? []),
  ] as unknown as EventRow[]
  const seen = new Set<string>()
  return rows.filter((e) => {
    if (!e.listings || seen.has(e.listing_id)) return false
    seen.add(e.listing_id)
    return true
  })
}

/** A place as the planner sees it, that Saturday. */
export function plannerPlace(
  row: ListingRow,
  source: PlaceSource,
  opts: { parents: ReadonlyMap<string, string>; override: unknown }
): PlannerPlace {
  const d = detailsOf(row)
  const weekly = parseWeeklyHours(d?.hours ?? null)
  const override = opts.override ? (toHoursOverrides([opts.override])[0] ?? null) : null
  const known = Boolean(weekly || override)
  const day = known ? saturdayHours(weekly, override) : null
  const category = row.categories?.name ?? null
  const parent = row.categories?.parent_id ? (opts.parents.get(row.categories.parent_id) ?? null) : null
  return {
    id: row.id,
    name: row.name,
    href: buildEntityUrl(row.entity_type, row.cities?.slug, row.slug),
    imageSrc: resolveMediaPath(row.cover_image_path),
    area: category ?? row.cities?.name ?? null,
    kind: visitKind(category, parent),
    source,
    lat: typeof d?.lat === 'number' ? d.lat : null,
    lng: typeof d?.lng === 'number' ? d.lng : null,
    street: d?.address_line_1 ?? null,
    city: d?.city_text ?? null,
    state: d?.state ?? null,
    zip: d?.zip ?? null,
    hours: day ? hoursMinutes(day) : null,
    closed: known && !day,
    event: null,
  }
}

/** An event as the planner sees it: held at its time that Saturday. */
export function eventPlace(e: EventRow, source: PlaceSource, tz: string): PlannerPlace | null {
  const l = e.listings
  if (!l) return null
  const startsAt = new Date(e.starts_at)
  if (Number.isNaN(startsAt.getTime())) return null
  const endsAt = e.ends_at ? new Date(e.ends_at) : null
  const length =
    endsAt && !Number.isNaN(endsAt.getTime()) ? Math.round((endsAt.getTime() - startsAt.getTime()) / 60000) : EVENT_MINUTES
  return {
    id: l.id,
    name: l.name,
    href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
    imageSrc: resolveMediaPath(l.cover_image_path),
    area: e.venue_name ?? l.cities?.name ?? null,
    kind: 'show',
    source,
    lat: null,
    lng: null,
    street: e.venue_address,
    city: null,
    state: null,
    zip: null,
    hours: null,
    closed: false,
    event: { starts: minutesOfDay(startsAt, tz), minutes: clampMinutes(length) },
  }
}

/**
 * The places these ids name that Saturday, for a save to retime on the
 * server: published places to go, and events that day. Ids that are neither
 * are left out.
 */
export async function loadPlannerPlaces(
  supabase: Client,
  ids: readonly string[],
  opts: { saturday: string; timezone: string | null }
): Promise<Map<string, PlannerPlace>> {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return new Map()
  const tz = cleanTimezone(opts.timezone) ?? FALLBACK_TIMEZONE
  const [y, m, d] = opts.saturday.split('-').map(Number) as [number, number, number]
  const [listings, events, parents] = await Promise.all([
    readListings(supabase, unique),
    readEvents(supabase, {
      cityId: null,
      ids: unique,
      from: localMidnight(y, m, d, tz).toISOString(),
      until: localMidnight(y, m, d + 1, tz).toISOString(),
    }),
    readParents(supabase),
  ])
  const overrides = await readOverrides(
    supabase,
    listings.map((l) => l.id),
    opts.saturday
  )
  const out = new Map<string, PlannerPlace>()
  for (const l of listings) out.set(l.id, plannerPlace(l, 'nearby', { parents, override: overrides.get(l.id) }))
  for (const e of events) {
    const p = eventPlace(e, 'event', tz)
    if (p) out.set(p.id, p)
  }
  return out
}

/**
 * The member's Saturday: their saved day (if any) and the pool to plan from.
 * Null when the plan can't be read (the table missing, say). Never throws.
 */
export async function loadSaturdayDay(
  supabase: Client,
  userId: string,
  opts: { cover: Pick | null; more: readonly Pick[]; now?: Date }
): Promise<SaturdayDay | null> {
  try {
    const now = opts.now ?? new Date()
    const timezone = await memberTimezone(supabase, userId).catch(() => null)
    const tz = cleanTimezone(timezone) ?? FALLBACK_TIMEZONE
    const saturday = saturdayOf(now, timezone)
    const row = await readPlan(supabase, userId, saturday)
    if (row === undefined) return null

    const [saved, home, reminder, parents] = await Promise.all([
      memberSavedIds(supabase, userId).catch(() => [] as string[]),
      memberHome(supabase, userId).catch(() => ({ hasPlace: false, city: null })),
      readReminder(supabase, userId, now, timezone).catch(() => 'none' as const),
      readParents(supabase).catch(() => new Map<string, string>()),
    ])
    const cityId = home.city?.id ?? null
    const origin = await readHomePoint(supabase, userId, cityId).catch(() => null)

    const savedIds = saved.slice(0, SAVED_READ)
    const savedSet = new Set(saved)
    const pickIds = [...(opts.cover ? [opts.cover.listingId] : []), ...opts.more.map((p) => p.listingId)]
    const planIds = (row?.stops ?? []).map((s) => s.id)
    const [y, m, d] = saturday.split('-').map(Number) as [number, number, number]
    const [listings, events] = await Promise.all([
      readListings(supabase, [...new Set([...savedIds, ...pickIds, ...planIds])]),
      readEvents(supabase, {
        cityId,
        ids: [...new Set([...savedIds, ...planIds])],
        from: localMidnight(y, m, d, tz).toISOString(),
        until: localMidnight(y, m, d + 1, tz).toISOString(),
      }),
    ])
    // No home set: look near the member's own places instead, so the day can
    // still fill. `origin` stays null, so nothing says "from home".
    const anchor = origin ?? anchorPoint(listings, [...savedIds, ...pickIds, ...planIds])
    const nearby = anchor ? await readNearby(supabase, anchor).catch(() => [] as ListingRow[]) : []

    const rows = new Map<string, ListingRow>()
    for (const l of [...listings, ...nearby]) rows.set(l.id, l)
    const overrides = await readOverrides(supabase, [...rows.keys()], saturday)
    const picks = new Set(pickIds)
    const sourceOf = (id: string): PlaceSource => (savedSet.has(id) ? 'saved' : picks.has(id) ? 'pick' : 'nearby')

    const pool: PlannerPlace[] = []
    for (const l of rows.values()) pool.push(plannerPlace(l, sourceOf(l.id), { parents, override: overrides.get(l.id) }))
    for (const e of events) {
      const p = eventPlace(e, savedSet.has(e.listing_id) ? 'saved' : 'event', tz)
      if (p) pool.push(p)
    }

    const places = new Map(pool.map((p) => [p.id, p]))
    const start = row?.start ?? DEFAULT_START
    const mode = row?.mode ?? 'drive'
    const stops = row?.status === 'planned' ? restore(row.stops, places, { start, mode }) : []
    return { saturday, timezone: tz, status: row?.status ?? 'none', start, mode, stops, pool, origin, reminder }
  } catch {
    return null
  }
}

/** Plan Your Saturday, the card on My Account. Never throws. */
export async function loadSaturday(
  supabase: Client,
  userId: string,
  opts: { cover: Pick | null; more: readonly Pick[]; now?: Date }
): Promise<SaturdayCard> {
  const day = await loadSaturdayDay(supabase, userId, opts)
  if (!day) return { show: false }
  const places = new Map(day.pool.map((p) => [p.id, p]))
  return composeSaturdayCard({
    saturday: day.saturday,
    status: day.status,
    timed: retime(day.stops, places, { start: day.start, mode: day.mode }),
    mode: day.mode,
    canBuild: canBuild(day.pool),
    reminder: day.reminder,
  })
}
