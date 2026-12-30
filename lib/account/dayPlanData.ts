import 'server-only'

import { memberHome, memberSavedIds, memberTimezone } from '@/lib/account/memberReads'
import type { Pick } from '@/lib/account/picks'
import { eventKind, eventPurpose, pickWhy } from '@/lib/account/dayWords'
import {
  addDays,
  chipHeading,
  dateChips,
  dayHours,
  hoursMayDiffer,
  isPlanDate,
  lastPlanDate,
  mayDifferLine,
  minutesNow,
  startChip,
  todayOf,
  type ReminderState,
} from '@/lib/account/planDay'
import {
  DEFAULT_START,
  DEFAULT_UNTIL,
  MAX_BUSY,
  canBuild,
  clampMinutes,
  composeDayCard,
  fromHHMM,
  fromUntil,
  hoursMinutes,
  restore,
  hoursChanged,
  retime,
  visitKind,
  type Busy,
  type DayCard,
  type PlaceSource,
  type PlanStop,
  type PlannerPlace,
  type TravelMode,
  type UpcomingPlan,
} from '@/lib/account/dayPlanner'
import { localMidnight } from '@/lib/account/yourWeek'
import { isFeatureEnabled } from '@/lib/env'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { parseWeeklyHours } from '@/lib/listings/hours'
import { HOURS_OVERRIDE_COLUMNS, toHoursOverrides } from '@/lib/listings/hoursOverrides'
import { buildEntityUrl } from '@/lib/listings/url'
import { distanceMiles, radiusBounds, type LatLng } from '@/lib/map/distance'
import { isoToWallTime } from '@/lib/events/eventZone'
import { cleanTimezone, FALLBACK_TIMEZONE } from '@/lib/notify/timezone'
import type { createClient } from '@/lib/supabase/server'

// Ticket 414 (founder 12-20): the reads for Plan Your Day. The member's own
// session reads their own day_plans rows (RLS) and public listing data. The
// pool Build My Day draws from, for one date:
//   saves (newest 30), this week's picks, places within 10 miles of home
//   (nearest 60), and events that day (home city, or saved).
// A place's hours are that weekday's, with the owner's Holiday Hours for the
// date winning. Times are in the member's saved zone (memberTimezone).
// Every read fails quiet, a missing table included: the card is then not
// shown, and the rest of the page is untouched.

type Client = Awaited<ReturnType<typeof createClient>>

/** Saved places looked at, newest first. */
const SAVED_READ = 30
/** Places near home: within this many miles, the nearest this many. */
export const NEARBY_MILES = 10
export const NEARBY_KEEP = 60
/** Of each sort of place, the nearest few are kept however far down the list they are. */
const NEARBY_EACH = 4
/** Places read from the box around home before the nearest are kept. */
const NEARBY_READ = 250
const EVENTS_READ = 40
/** An event with no end listed is planned as two hours. */
const EVENT_MINUTES = 120
/** Places you go to. Online and come-to-you businesses have no door to plan a day around. */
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
  /** The event's own zone. */
  timezone?: string | null
  venue_name: string | null
  venue_address: string | null
  /** The venue's map point (414 round 4); null when online or not mapped. */
  lat?: number | string | null
  lng?: number | string | null
  city_text?: string | null
  state?: string | null
  listings: {
    id: string
    name: string
    slug: string
    entity_type: string
    cover_image_path: string | null
    cities: { name: string; slug: string } | null
    /** The event's subcategory, for its purpose. */
    categories?: { name: string; parent_id: string | null } | null
  } | null
}

const EVENT_COLS =
  'listing_id, starts_at, ends_at, timezone, venue_name, venue_address, lat, lng, city_text, state, listings!listing_details_event_listing_id_fkey!inner(id, name, slug, entity_type, cover_image_path, cities!listings_city_id_fkey(name, slug), categories!listings_category_id_fkey(name, parent_id))'

/** A saved day: its window, Busy times, travel mode and the stops as kept. */
export interface DayRow {
  date: string
  start: number
  until: number
  busy: Busy[]
  mode: TravelMode
  stops: { id: string; starts: number; minutes: number; kind: 'place' | 'event' }[]
}

/** Everything the planner page needs for one member's day. */
export interface PlanDay {
  date: string
  /** Today in the member's zone. */
  today: string
  /** Minutes past midnight now, in the member's zone. */
  now: number
  timezone: string
  /** A plan is saved for this date. */
  saved: boolean
  start: number
  until: number
  busy: Busy[]
  mode: TravelMode
  /** The saved day, back as stops (gone places dropped). Empty with no plan. */
  stops: PlanStop[]
  pool: PlannerPlace[]
  /** Where the day starts from, for the first stop's distance: where they are, else their area. Null when unknown. */
  origin: LatLng | null
  /** What `origin` is: their location (from this browser), their area, or nothing known. */
  from: PlanFrom
  reminder: ReminderState
  /** A saved stop now opens later than its saved time: "Now Opens 11 AM". */
  hoursChanged: string | null
  /** Every saved plan from Today to Today + 30, soonest first. */
  upcoming: UpcomingPlan[]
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

/** Busy as stored: [{starts, ends}], ends may be 24:00. Bad entries are dropped. */
export function parseBusy(value: unknown): Busy[] {
  return (Array.isArray(value) ? value : []).slice(0, MAX_BUSY).flatMap((b: unknown) => {
    const v = (b ?? {}) as { starts?: unknown; ends?: unknown }
    const starts = fromHHMM(v.starts)
    const ends = fromUntil(v.ends)
    return starts !== null && ends !== null && ends > starts ? [{ starts, ends }] : []
  })
}

/** A day_plans row as the app reads it; null when it isn't one. */
export function parsePlanRow(data: unknown): DayRow | null {
  const row = (data ?? {}) as {
    plan_date?: unknown
    start_time?: unknown
    end_time?: unknown
    busy?: unknown
    travel_mode?: unknown
    stops?: unknown
  }
  if (typeof row.plan_date !== 'string' || !Array.isArray(row.stops)) return null
  const stops = row.stops.flatMap((s: unknown) => {
    const v = (s ?? {}) as { listing_id?: unknown; starts?: unknown; minutes?: unknown; kind?: unknown }
    const starts = fromHHMM(v.starts)
    if (typeof v.listing_id !== 'string' || starts === null || typeof v.minutes !== 'number') return []
    return [{ id: v.listing_id, starts, minutes: clampMinutes(v.minutes), kind: v.kind === 'event' ? ('event' as const) : ('place' as const) }]
  })
  const start = fromHHMM(row.start_time) ?? DEFAULT_START
  const until = fromUntil(row.end_time) ?? DEFAULT_UNTIL
  return {
    date: row.plan_date,
    start,
    until: until > start ? until : DEFAULT_UNTIL,
    busy: parseBusy(row.busy),
    mode: row.travel_mode === 'walk' ? 'walk' : 'drive',
    stops,
  }
}

const PLAN_COLS = 'plan_date, start_time, end_time, busy, travel_mode, stops'

/** The member's plan for that date. Undefined when the read failed (table missing, say). */
export async function readPlan(supabase: Client, userId: string, date: string): Promise<DayRow | null | undefined> {
  const { data, error } = await supabase
    .from('day_plans' as never)
    .select(PLAN_COLS)
    .eq('user_id', userId)
    .eq('plan_date', date)
    .maybeSingle()
  if (error) return undefined
  if (!data) return null
  return parsePlanRow(data)
}

/** The member's plans from `from` to `until` (YYYY-MM-DD), soonest first. Undefined when the read failed. */
export async function readUpcoming(supabase: Client, userId: string, from: string, until: string): Promise<DayRow[] | undefined> {
  const { data, error } = await supabase
    .from('day_plans' as never)
    .select(PLAN_COLS)
    .eq('user_id', userId)
    .gte('plan_date', from)
    .lte('plan_date', until)
    .order('plan_date')
    .limit(40)
  if (error) return undefined
  return ((data ?? []) as unknown[]).flatMap((r) => parsePlanRow(r) ?? [])
}

/** A saved plan as a line in the lists. */
export function upcomingOf(row: DayRow): UpcomingPlan {
  return { date: row.date, start: row.start, until: row.until, stops: row.stops.length }
}

/** The reminder line: only when alerts are on sitewide, and not for a plan that is today. */
async function readReminder(supabase: Client, userId: string, date: string, today: string): Promise<ReminderState> {
  if (!isFeatureEnabled('habits')) return 'none'
  if (date === today) return 'none'
  const { data, error } = await supabase
    .from('notification_prefs')
    .select('day_plan' as never)
    .eq('user_id', userId)
    .maybeSingle()
  if (error) return 'none'
  return (data as unknown as { day_plan?: boolean } | null)?.day_plan === true ? 'on' : 'off'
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

async function readOverrides(supabase: Client, ids: string[], date: string): Promise<Map<string, unknown>> {
  if (ids.length === 0) return new Map()
  const { data, error } = await supabase
    .from('listing_hours_overrides')
    .select(`listing_id, ${HOURS_OVERRIDE_COLUMNS}` as never)
    .in('listing_id', ids)
    .eq('date', date)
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
async function readNearby(supabase: Client, home: LatLng, parents: ReadonlyMap<string, string>): Promise<ListingRow[]> {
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
  return nearestRows((data ?? []) as unknown as ListingRow[], home, (row) => sortOf(row, parents))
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

/** The sort of place a row is, for keeping a few of each. Bookstores and sit-down restaurants count apart: some kinds of day lead with them. */
function sortOf(row: ListingRow, parents: ReadonlyMap<string, string>): string | null {
  const category = row.categories?.name ?? null
  if (category === 'Bookstores' || category === 'Restaurants') return category
  const kind = visitKind(category, row.categories?.parent_id ? parents.get(row.categories.parent_id) : null)
  return kind === 'service' || kind === 'general' ? null : kind
}

/**
 * The rows within NEARBY_MILES of home, nearest first: the nearest
 * NEARBY_KEEP, plus the nearest few of each sort past those (ticket 476), so
 * a street of restaurants can't crowd out the only museum.
 */
export function nearestRows(rows: readonly ListingRow[], home: LatLng, sort?: (row: ListingRow) => string | null): ListingRow[] {
  const had = new Map<string, number>()
  return rows
    .map((row) => {
      const d = detailsOf(row)
      const miles = d && typeof d.lat === 'number' && typeof d.lng === 'number' ? distanceMiles(home, { lat: d.lat, lng: d.lng }) : Infinity
      return { row, miles }
    })
    .filter((x) => x.miles <= NEARBY_MILES)
    .sort((a, b) => a.miles - b.miles)
    .filter((x, i) => {
      const key = sort?.(x.row) ?? null
      const n = key ? (had.get(key) ?? 0) : NEARBY_EACH
      if (key) had.set(key, n + 1)
      return i < NEARBY_KEEP || n < NEARBY_EACH
    })
    .map((x) => x.row)
}

/** Where an event is held decides its clock (ticket 454); the member's zone only when none was saved. */
const zoneOf = (e: { timezone?: string | null }, tz: string) => cleanTimezone(e.timezone) ?? tz

/** Events that day, on their own calendar: in the home city, plus any of `ids` (saved, or in the plan). */
async function readEvents(
  supabase: Client,
  opts: { cityId: string | null; ids: string[]; date: string; tz: string }
): Promise<EventRow[]> {
  const { from, until } = aroundDate(opts.date, opts.tz)
  const base = () =>
    supabase
      .from('listing_details_event')
      .select(EVENT_COLS as never)
      .gte('starts_at', from)
      .lt('starts_at', until)
      .eq('listings.status', 'published')
      .is('listings.deleted_at', null)
  const [city, byId] = await Promise.all([
    opts.cityId ? base().eq('listings.city_id', opts.cityId).order('starts_at').limit(EVENTS_READ * 3) : null,
    opts.ids.length ? base().in('listing_id', opts.ids).limit(EVENTS_READ * 3) : null,
  ])
  const rows = [
    ...((city && !city.error ? city.data : null) ?? []),
    ...((byId && !byId.error ? byId.data : null) ?? []),
  ] as unknown as EventRow[]
  const seen = new Set<string>()
  return rows.filter((e) => {
    if (!e.listings || seen.has(e.listing_id)) return false
    if (isoToWallTime(e.starts_at, zoneOf(e, opts.tz)).slice(0, 10) !== opts.date) return false
    seen.add(e.listing_id)
    return true
  })
}

/** A place as the planner sees it, on `date`. */
export function plannerPlace(
  row: ListingRow,
  source: PlaceSource,
  opts: { date: string; parents: ReadonlyMap<string, string>; override: unknown }
): PlannerPlace {
  const d = detailsOf(row)
  const weekly = parseWeeklyHours(d?.hours ?? null)
  const override = opts.override ? (toHoursOverrides([opts.override])[0] ?? null) : null
  const known = Boolean(weekly || override)
  const day = known ? dayHours(weekly, opts.date, override) : null
  // The owner set nothing for this date, and it's one where hours often change.
  const note = !override && hoursMayDiffer(opts.date) ? mayDifferLine(opts.date) : null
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
    city: d?.city_text?.trim() || (row.cities?.name ?? null),
    state: d?.state ?? null,
    zip: d?.zip ?? null,
    hours: day ? hoursMinutes(day) : null,
    closed: known && !day,
    event: null,
    category,
    ...(note ? { note } : {}),
  }
}

/** A numeric column as a number: PostgREST sends `numeric` as a number or a string. */
function num(v: number | string | null | undefined): number | null {
  const n = typeof v === 'string' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

/** An event as the planner sees it: held at its time that day, its purpose from its subcategory and title. */
export function eventPlace(
  e: EventRow,
  source: PlaceSource,
  tz: string,
  parents: ReadonlyMap<string, string> = new Map()
): PlannerPlace | null {
  const l = e.listings
  if (!l) return null
  const startsAt = new Date(e.starts_at)
  if (Number.isNaN(startsAt.getTime())) return null
  const zone = zoneOf(e, tz)
  const endsAt = e.ends_at ? new Date(e.ends_at) : null
  const length =
    endsAt && !Number.isNaN(endsAt.getTime()) ? Math.round((endsAt.getTime() - startsAt.getTime()) / 60000) : EVENT_MINUTES
  const category = l.categories?.name ?? null
  const parent = l.categories?.parent_id ? (parents.get(l.categories.parent_id) ?? null) : null
  const purpose = eventPurpose(category, parent, l.name)
  const lat = num(e.lat)
  const lng = num(e.lng)
  const point = lat !== null && lng !== null
  return {
    id: l.id,
    name: l.name,
    href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
    imageSrc: resolveMediaPath(l.cover_image_path),
    area: e.venue_name ?? l.cities?.name ?? null,
    kind: eventKind(purpose),
    source,
    lat: point ? lat : null,
    lng: point ? lng : null,
    street: e.venue_address,
    city: e.city_text ?? null,
    state: e.state ?? null,
    zip: null,
    hours: null,
    closed: false,
    event: { starts: minutesOfDay(startsAt, zone), minutes: clampMinutes(length), tz: zone },
    category,
    purpose,
  }
}

/** `date` in the zone with a day either side: an event elsewhere can fall on it by its own calendar. */
function aroundDate(date: string, tz: string): { from: string; until: string } {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return { from: localMidnight(y, m, d - 1, tz).toISOString(), until: localMidnight(y, m, d + 2, tz).toISOString() }
}

/**
 * The places these ids name on `date`, for a save to retime on the server:
 * published places to go, and events that day. Ids that are neither are left
 * out.
 */
export async function loadPlannerPlaces(
  supabase: Client,
  ids: readonly string[],
  opts: { date: string; timezone: string | null }
): Promise<Map<string, PlannerPlace>> {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return new Map()
  const tz = cleanTimezone(opts.timezone) ?? FALLBACK_TIMEZONE
  const [listings, events, parents] = await Promise.all([
    readListings(supabase, unique),
    readEvents(supabase, { cityId: null, ids: unique, date: opts.date, tz }),
    readParents(supabase),
  ])
  const overrides = await readOverrides(
    supabase,
    listings.map((l) => l.id),
    opts.date
  )
  const out = new Map<string, PlannerPlace>()
  for (const l of listings) out.set(l.id, plannerPlace(l, 'nearby', { date: opts.date, parents, override: overrides.get(l.id) }))
  for (const e of events) {
    const p = eventPlace(e, 'event', tz, parents)
    if (p) out.set(p.id, p)
  }
  return out
}

/** Where the day starts from: 'here' is the member's location from this browser; 'area' their home town or city. */
export type PlanFrom = 'here' | 'area' | 'none'

/** The interest a place answers: its top-level category, when the member chose it. */
export function interestOf(row: { categories: ListingRow['categories'] }, parents: ReadonlyMap<string, string>, interests: readonly string[]): string | null {
  const parent = row.categories?.parent_id ? parents.get(row.categories.parent_id) : row.categories?.name
  return parent && interests.includes(parent) ? parent : null
}

/**
 * The pool for one date: saves, picks, the plan's places, places near where
 * the member is (or their area) and events that day.
 */
async function readPool(
  supabase: Client,
  userId: string,
  opts: {
    date: string
    tz: string
    cover: Pick | null
    more: readonly Pick[]
    planIds: readonly string[]
    near?: LatLng | null
    interests?: readonly string[]
  }
): Promise<{ pool: PlannerPlace[]; origin: LatLng | null; from: PlanFrom }> {
  const [saved, home, parents] = await Promise.all([
    memberSavedIds(supabase, userId).catch(() => [] as string[]),
    memberHome(supabase, userId).catch(() => ({ hasPlace: false, city: null })),
    readParents(supabase).catch(() => new Map<string, string>()),
  ])
  const cityId = home.city?.id ?? null
  // Founder 12-20: where they are now wins over their area when the browser shared it.
  const area = opts.near ? null : await readHomePoint(supabase, userId, cityId).catch(() => null)
  const origin = opts.near ?? area
  const from: PlanFrom = opts.near ? 'here' : area ? 'area' : 'none'

  const savedIds = saved.slice(0, SAVED_READ)
  const savedSet = new Set(saved)
  const pickIds = [...(opts.cover ? [opts.cover.listingId] : []), ...opts.more.map((p) => p.listingId)]
  const planIds = [...opts.planIds]
  const [listings, events] = await Promise.all([
    readListings(supabase, [...new Set([...savedIds, ...pickIds, ...planIds])]),
    readEvents(supabase, { cityId, ids: [...new Set([...savedIds, ...planIds])], date: opts.date, tz: opts.tz }),
  ])
  // No home set: look near the member's own places instead, so the day can
  // still fill. `origin` stays null, so nothing says "from home".
  const anchor = origin ?? anchorPoint(listings, [...savedIds, ...pickIds, ...planIds])
  const nearby = anchor ? await readNearby(supabase, anchor, parents).catch(() => [] as ListingRow[]) : []

  const rows = new Map<string, ListingRow>()
  for (const l of [...listings, ...nearby]) rows.set(l.id, l)
  const overrides = await readOverrides(supabase, [...rows.keys()], opts.date)
  const picks = new Set(pickIds)
  const whyById = new Map(
    [...(opts.cover ? [opts.cover] : []), ...opts.more].map((p) => [p.listingId, pickWhy(p.reasonKind, p.reason)] as const)
  )
  const sourceOf = (id: string): PlaceSource => (savedSet.has(id) ? 'saved' : picks.has(id) ? 'pick' : 'nearby')

  const pool: PlannerPlace[] = []
  for (const l of rows.values()) {
    const source = sourceOf(l.id)
    const place = plannerPlace(l, source, { date: opts.date, parents, override: overrides.get(l.id) })
    const why = source === 'pick' ? whyById.get(l.id) : null
    // A place nearby in a category they chose ranks ahead of the others, and says so (ticket 476).
    const chose = source === 'nearby' ? interestOf(l, parents, opts.interests ?? []) : null
    pool.push(why ? { ...place, pickWhy: why } : chose ? { ...place, match: true, pickWhy: `Because You Chose ${chose}` } : place)
  }
  for (const e of events) {
    const p = eventPlace(e, savedSet.has(e.listing_id) ? 'saved' : 'event', opts.tz, parents)
    if (p) pool.push(p)
  }
  return { pool, origin, from }
}

/**
 * The member's day: their saved plan for `date` (if any), every plan coming
 * up, and the pool to plan from. A date outside Today..+30 (or none) falls
 * back to the start chip (This Saturday). Null when plans can't be read (the
 * table missing, say). Never throws.
 */
export async function loadPlanDay(
  supabase: Client,
  userId: string,
  opts: {
    date?: string | null
    cover: Pick | null
    more: readonly Pick[]
    now?: Date
    near?: LatLng | null
    /** The interests they chose, by label: "Arts & Culture" (ticket 476). */
    interests?: readonly string[]
  }
): Promise<PlanDay | null> {
  try {
    const now = opts.now ?? new Date()
    const timezone = await memberTimezone(supabase, userId).catch(() => null)
    const tz = cleanTimezone(timezone) ?? FALLBACK_TIMEZONE
    const today = todayOf(now, tz)
    const date = isPlanDate(opts.date, now, tz) ? opts.date : startChip(dateChips(today))
    const [row, upcoming] = await Promise.all([
      readPlan(supabase, userId, date),
      readUpcoming(supabase, userId, today, lastPlanDate(now, tz)),
    ])
    if (row === undefined || upcoming === undefined) return null
    return await dayFor(supabase, userId, { date, today, now, tz, row, upcoming, cover: opts.cover, more: opts.more, near: opts.near ?? null, interests: opts.interests })
  } catch {
    return null
  }
}

async function dayFor(
  supabase: Client,
  userId: string,
  o: {
    date: string
    today: string
    now: Date
    tz: string
    row: DayRow | null
    upcoming: DayRow[]
    cover: Pick | null
    more: readonly Pick[]
    /** The member's location from this browser; the card on My Account has none. */
    near?: LatLng | null
    interests?: readonly string[]
  }
): Promise<PlanDay> {
  const [{ pool, origin, from }, reminder] = await Promise.all([
    readPool(supabase, userId, {
      date: o.date,
      tz: o.tz,
      cover: o.cover,
      more: o.more,
      planIds: (o.row?.stops ?? []).map((s) => s.id),
      near: o.near,
      interests: o.interests,
    }),
    readReminder(supabase, userId, o.date, o.today).catch(() => 'none' as const),
  ])
  const places = new Map(pool.map((p) => [p.id, p]))
  const start = o.row?.start ?? DEFAULT_START
  const until = o.row?.until ?? DEFAULT_UNTIL
  const busy = o.row?.busy ?? []
  const mode = o.row?.mode ?? 'drive'
  const stops = o.row ? restore(o.row.stops, places, { start, until, busy, mode }) : []
  return {
    date: o.date,
    today: o.today,
    now: minutesNow(o.now, o.tz),
    timezone: o.tz,
    saved: Boolean(o.row),
    start,
    until,
    busy,
    mode,
    stops,
    pool,
    origin,
    from,
    reminder,
    hoursChanged: o.row ? hoursChanged(o.row.stops, places) : null,
    upcoming: o.upcoming.map(upcomingOf),
  }
}

/**
 * Plan Your Day, the card on My Account (D4 B). The next saved plan with up
 * to 2 more; with none, date chips starting on This Saturday. `hiddenUntil`
 * is the Hide This Card cookie: the card stays hidden through that date.
 * Never throws.
 */
export async function loadDayCard(
  supabase: Client,
  userId: string,
  opts: { cover: Pick | null; more: readonly Pick[]; now?: Date; hiddenUntil?: string | null; interests?: readonly string[] }
): Promise<DayCard> {
  try {
    const now = opts.now ?? new Date()
    const timezone = await memberTimezone(supabase, userId).catch(() => null)
    const tz = cleanTimezone(timezone) ?? FALLBACK_TIMEZONE
    const today = todayOf(now, tz)
    if (opts.hiddenUntil && opts.hiddenUntil >= today) return { show: false }
    const upcoming = await readUpcoming(supabase, userId, today, lastPlanDate(now, tz))
    if (upcoming === undefined) return { show: false }
    const chips = dateChips(today)
    const chosen = startChip(chips)
    const next = upcoming[0] ?? null
    const day = await dayFor(supabase, userId, {
      date: next?.date ?? chosen,
      today,
      now,
      tz,
      row: next,
      upcoming,
      cover: opts.cover,
      more: opts.more,
      interests: opts.interests,
    })
    const places = new Map(day.pool.map((p) => [p.id, p]))
    const schedule = { start: day.start, until: day.until, busy: day.busy, mode: day.mode }
    return composeDayCard({
      next: next ? { date: next.date, ...schedule, timed: retime(day.stops, places, schedule) } : null,
      today,
      now: day.now,
      others: upcoming.slice(1).map(upcomingOf),
      chips: chips.map((d, i) => ({
        date: d,
        label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : chipHeading(d, today).split(',')[0]!,
        heading: chipHeading(d, today),
      })),
      chosen,
      canBuild: canBuild(day.pool),
      reminder: day.reminder,
      knows: !!opts.interests?.length || day.pool.some((p) => p.source === 'saved' || p.source === 'pick'),
    })
  } catch {
    return { show: false }
  }
}

/** The last date the card can be hidden until: the date it showed. Kept in Today..+30. */
export function hideUntilFor(date: string, today: string): string {
  return date < today ? today : date > addDays(today, 30) ? addDays(today, 30) : date
}
