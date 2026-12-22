import 'server-only'

import { memberTimezone } from '@/lib/account/memberReads'
import { pickWeekOf, type Pick } from '@/lib/account/picks'
import { composeYourMonth, hasStarted, stampDate, type PickVisit, type YourMonth } from '@/lib/account/yourMonth'
import { buildEntityUrl } from '@/lib/listings/url'
import type { createClient, createServiceClient } from '@/lib/supabase/server'

// Ticket 413 (My Account round 3, G1): the reads for Your {Month} and the
// Been There stamp on Found for You. The member's own session reads their own
// pick_visits rows (RLS). Every read fails quiet, a missing table or column
// included: G1 is then off, and the rest of the page is untouched.
// Nothing here sends or queues anything (R2).

type Client = Awaited<ReturnType<typeof createClient>>
type Service = ReturnType<typeof createServiceClient>

const DAY_MS = 24 * 60 * 60 * 1000
/** Far enough back for last month's final pick week, tapped this month. */
const READ_BACK_DAYS = 40

export interface MonthState {
  /** False when the member turned Progress and Stamps off, hasn't had a Thursday yet, or a read failed. */
  on: boolean
  /** This pick week, "2026-W51". */
  pickWeek: string
  record: YourMonth | null
  /** This week's pick's stamp ("Dec 20"), or null when not tapped. */
  currentStamp: string | null
  /** Whether this week's pick is already kept in pick_visits. */
  currentKept: boolean
}

interface VisitRow {
  listing_id: string
  pick_week: string
  picked_at: string
  tapped_at: string | null
  listings: { name: string; slug: string; entity_type: string; cities: { slug: string } | null } | null
}

const OFF = (pickWeek: string): MonthState => ({ on: false, pickWeek, record: null, currentStamp: null, currentKept: false })

/** Progress and Stamps, Settings, Privacy: true unless they turned it off. Null when the read fails. */
export async function readShowProgress(supabase: Client, userId: string): Promise<{ show: boolean; createdAt: string | null } | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('created_at, hide_progress' as never)
    .eq('id', userId)
    .maybeSingle()
  if (error || !data) return null
  const row = data as unknown as { created_at: string | null; hide_progress: boolean | null }
  return { show: row.hide_progress !== true, createdAt: row.created_at }
}

/** Your {Month} and this week's stamp, for one member. Never throws. */
export async function loadYourMonth(
  supabase: Client,
  userId: string,
  opts: { cover: Pick | null; now?: Date }
): Promise<MonthState> {
  const now = opts.now ?? new Date()
  const timezone = await memberTimezone(supabase, userId).catch(() => null)
  const pickWeek = pickWeekOf(now, timezone)
  try {
    const progress = await readShowProgress(supabase, userId)
    if (!progress?.show || !hasStarted(progress.createdAt, now, timezone)) return OFF(pickWeek)

    const since = new Date(now.getTime() - READ_BACK_DAYS * DAY_MS).toISOString()
    const { data, error } = await supabase
      .from('pick_visits' as never)
      .select('listing_id, pick_week, picked_at, tapped_at, listings(name, slug, entity_type, cities!listings_city_id_fkey(slug))')
      .eq('user_id', userId)
      .gte('picked_at', since)
      .order('picked_at', { ascending: false })
      .limit(20)
    if (error) return OFF(pickWeek)

    // A place that is no longer published comes back without its listing: left out.
    const visits: PickVisit[] = ((data ?? []) as unknown as VisitRow[]).flatMap((r) =>
      r.listings
        ? [
            {
              listingId: r.listing_id,
              name: r.listings.name,
              href: buildEntityUrl(r.listings.entity_type, r.listings.cities?.slug, r.listings.slug),
              pickWeek: r.pick_week,
              pickedAt: r.picked_at,
              tappedAt: r.tapped_at,
            },
          ]
        : []
    )
    const cover = opts.cover
    const kept = cover ? visits.find((v) => v.pickWeek === pickWeek && v.listingId === cover.listingId) : undefined
    const current: PickVisit | null = cover
      ? kept ?? { listingId: cover.listingId, name: cover.name, href: cover.href, pickWeek, pickedAt: now.toISOString(), tappedAt: null }
      : null

    return {
      on: true,
      pickWeek,
      record: composeYourMonth({ now, timezone, visits, current }),
      currentStamp: kept?.tappedAt ? stampDate(kept.tappedAt, timezone) : null,
      currentKept: !!kept,
    }
  } catch {
    return OFF(pickWeek)
  }
}

/**
 * Keep this week's pick so it stays on the record after the picks turn over.
 * Runs after the response with the service client, as bumpVisit does. A row
 * already there is left alone. Fails quiet.
 */
export async function keepPick(service: Service, userId: string, listingId: string, pickWeek: string): Promise<void> {
  try {
    await service
      .from('pick_visits' as never)
      .upsert({ user_id: userId, listing_id: listingId, pick_week: pickWeek } as never, {
        onConflict: 'user_id,listing_id,pick_week',
        ignoreDuplicates: true,
      })
  } catch {
    // The record just misses this week's row until the next visit.
  }
}
