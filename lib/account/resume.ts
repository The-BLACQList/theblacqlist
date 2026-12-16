import 'server-only'

import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import { buildEntityUrl } from '@/lib/listings/url'
import type { createClient } from '@/lib/supabase/server'

// Ticket 363 (ported to main by 379): Pick Up Where You Left Off on My
// Account. On main it is the last business the member looked at and did not
// save. The unfinished Add Your Business draft lives in the browser, so the
// card adds that row itself. The Shop rows (a stale Saved List, a draft
// product) stay on staging/shop. A failed read drops the row: a missing row
// beats a broken account page. Behind FEATURE_ACCOUNT_HOME.

type Client = Awaited<ReturnType<typeof createClient>>

export interface ResumeItem {
  key: 'viewed'
  label: string
  detail: string
  href: string
}

export const RESUME_MAX = 3
const VIEW_WINDOW_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000

export interface ResumeOptions {
  now?: Date
}

async function lastViewed(supabase: Client, userId: string, now: Date): Promise<ResumeItem | null> {
  const since = new Date(now.getTime() - VIEW_WINDOW_DAYS * DAY_MS).toISOString()
  const { data: events, error } = await supabase
    .from('analytics_events')
    .select('entity_id')
    .eq('user_id', userId)
    .eq('event_name', ANALYTICS_EVENTS.PAGE_VIEW)
    .eq('entity_type', 'listing')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) return null
  const ids = [...new Set((events ?? []).map((e) => e.entity_id).filter((id): id is string => !!id))]
  if (ids.length === 0) return null

  const [{ data: listings }, { data: saves }] = await Promise.all([
    supabase
      .from('listings')
      .select('id, name, slug, entity_type, owner_user_id, cities!listings_city_id_fkey(slug)')
      .in('id', ids)
      .eq('status', 'published')
      .is('deleted_at', null),
    supabase.from('saves').select('listing_id').eq('user_id', userId).in('listing_id', ids),
  ])
  const saved = new Set((saves ?? []).map((s) => s.listing_id))
  const byId = new Map(
    ((listings ?? []) as unknown as Array<{
      id: string
      name: string
      slug: string
      entity_type: string
      owner_user_id: string | null
      cities: { slug: string } | null
    }>).map((l) => [l.id, l])
  )
  // The newest one they haven't saved and don't own: a saved one is already
  // on their Saved page.
  for (const id of ids) {
    const l = byId.get(id)
    if (!l || saved.has(id) || l.owner_user_id === userId) continue
    return {
      key: 'viewed',
      label: `Back to ${l.name}`,
      detail: 'You looked at this business. Save it to keep it close.',
      href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
    }
  }
  return null
}

export async function loadResume(supabase: Client, userId: string, opts: ResumeOptions = {}): Promise<ResumeItem[]> {
  const now = opts.now ?? new Date()
  const settled = await Promise.allSettled([lastViewed(supabase, userId, now)])
  return settled
    .map((r) => (r.status === 'fulfilled' ? r.value : null))
    .filter((r): r is ResumeItem => r !== null)
    .slice(0, RESUME_MAX)
}
