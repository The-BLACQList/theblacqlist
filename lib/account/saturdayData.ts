import 'server-only'

import { memberHome, memberSavedIds, memberTimezone } from '@/lib/account/memberReads'
import type { Pick } from '@/lib/account/picks'
import {
  composeSaturday,
  pickSaturdayPlaces,
  saturdayOf,
  saturdayOption,
  type ReminderState,
  type SaturdayCandidate,
  type SaturdayCard,
  type SaturdayOption,
  type SaturdayPlanRow,
} from '@/lib/account/saturday'
import { isFeatureEnabled } from '@/lib/env'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { parseWeeklyHours } from '@/lib/listings/hours'
import { HOURS_OVERRIDE_COLUMNS, toHoursOverrides } from '@/lib/listings/hoursOverrides'
import { localClock } from '@/lib/notify/clock'
import { buildEntityUrl } from '@/lib/listings/url'
import type { createClient } from '@/lib/supabase/server'

// Ticket 414 (My Account round 3, G0): the reads for Plan Your Saturday. The
// member's own session reads their own saturday_plans row (RLS) and public
// listing data. Every read fails quiet, a missing table included: the card is
// then not shown, and the rest of the page is untouched.

type Client = Awaited<ReturnType<typeof createClient>>

/** Saved places looked at, newest first. */
const SAVED_READ = 30

interface ListingRow {
  id: string
  name: string
  slug: string
  entity_type: string
  cover_image_path: string | null
  city_id: string | null
  location_type: string | null
  categories: { name: string } | null
  cities: { name: string; slug: string } | null
  listing_details_business: { hours: unknown } | { hours: unknown }[] | null
}

const LISTING_COLS =
  'id, name, slug, entity_type, cover_image_path, city_id, location_type, categories(name), cities!listings_city_id_fkey(name, slug), listing_details_business(hours)'

const HIDDEN: SaturdayCard = { show: false }

function detailsOf(row: ListingRow): unknown {
  const d = row.listing_details_business
  return (Array.isArray(d) ? d[0]?.hours : d?.hours) ?? null
}

/** The member's row for that Saturday. Undefined when the read failed (table missing, say). */
async function readPlan(supabase: Client, userId: string, saturday: string): Promise<SaturdayPlanRow | null | undefined> {
  const { data, error } = await supabase
    .from('saturday_plans' as never)
    .select('status, listing_id')
    .eq('user_id', userId)
    .eq('saturday', saturday)
    .maybeSingle()
  if (error) return undefined
  if (!data) return null
  const row = data as unknown as { status: string; listing_id: string | null }
  if (row.status !== 'planned' && row.status !== 'skipped') return null
  return { status: row.status, listingId: row.listing_id }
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

async function readCandidates(supabase: Client, ids: string[], saturday: string): Promise<SaturdayCandidate[]> {
  if (ids.length === 0) return []
  const [listings, overrides] = await Promise.all([
    supabase
      .from('listings')
      .select(LISTING_COLS as never)
      .in('id', ids)
      .eq('status', 'published')
      .is('deleted_at', null)
      .not('entity_type', 'in', '(job,event)'),
    supabase
      .from('listing_hours_overrides')
      .select(`listing_id, ${HOURS_OVERRIDE_COLUMNS}` as never)
      .in('listing_id', ids)
      .eq('date', saturday),
  ])
  if (listings.error) return []
  const overrideOf = new Map<string, unknown>()
  if (!overrides.error) for (const o of (overrides.data ?? []) as unknown as { listing_id: string }[]) overrideOf.set(o.listing_id, o)
  const byId = new Map(((listings.data ?? []) as unknown as ListingRow[]).map((l) => [l.id, l]))
  // Keep the order asked for: the pick, then saves newest first, then the other picks.
  return ids.flatMap((id) => {
    const l = byId.get(id)
    if (!l) return []
    const override = overrideOf.has(id) ? (toHoursOverrides([overrideOf.get(id)])[0] ?? null) : null
    return [
      {
        listingId: l.id,
        name: l.name,
        href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
        imageSrc: resolveMediaPath(l.cover_image_path),
        area: l.categories?.name ?? l.cities?.name ?? null,
        cityId: l.city_id,
        locationType: l.location_type,
        hours: parseWeeklyHours(detailsOf(l)),
        override,
      },
    ]
  })
}

/** Plan Your Saturday for one member. Never throws. */
export async function loadSaturday(
  supabase: Client,
  userId: string,
  opts: { cover: Pick | null; more: readonly Pick[]; now?: Date }
): Promise<SaturdayCard> {
  try {
    const now = opts.now ?? new Date()
    const timezone = await memberTimezone(supabase, userId).catch(() => null)
    const saturday = saturdayOf(now, timezone)
    const row = await readPlan(supabase, userId, saturday)
    if (row === undefined || row?.status === 'skipped') return HIDDEN

    const [saved, home, reminder] = await Promise.all([
      memberSavedIds(supabase, userId).catch(() => [] as string[]),
      memberHome(supabase, userId).catch(() => ({ hasPlace: false, city: null })),
      readReminder(supabase, userId, now, timezone).catch(() => 'none' as const),
    ])

    // The pick, then saves newest first, then the other picks; the planned place too.
    const ids = [
      ...new Set([
        ...(opts.cover ? [opts.cover.listingId] : []),
        ...saved.slice(0, SAVED_READ),
        ...opts.more.map((p) => p.listingId),
        ...(row?.listingId ? [row.listingId] : []),
      ]),
    ]
    const candidates = await readCandidates(supabase, ids, saturday)
    const options = pickSaturdayPlaces(candidates, { homeCityId: home.city?.id ?? null })
    const c = row?.listingId ? candidates.find((x) => x.listingId === row.listingId) : undefined
    // A plan whose place has since closed for the day still shows, saying so.
    const planned: SaturdayOption | null = c
      ? (saturdayOption(c) ?? { listingId: c.listingId, name: c.name, href: c.href, imageSrc: c.imageSrc, area: c.area, hours: 'Closed This Saturday' })
      : null
    return composeSaturday({ saturday, row, options, planned, reminder })
  } catch {
    return HIDDEN
  }
}
