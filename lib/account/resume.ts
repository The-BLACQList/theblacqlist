import 'server-only'

import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import { buildEntityUrl } from '@/lib/listings/url'
import type { createClient } from '@/lib/supabase/server'

// Ticket 363: Pick Up Where You Left Off on My Account (habit plan B3).
// Up to three rows from what the member already started: the last business
// they looked at, a Shop list not shopped in a week, and for sellers a
// product still in draft. On main (ported by 379) only the first row exists;
// the Shop rows live here on staging/shop. The unfinished Add Your Business
// draft lives in the browser, so the card adds that row itself. Each read
// fails quiet: a missing row beats a broken account page.

type Client = Awaited<ReturnType<typeof createClient>>

export interface ResumeItem {
  key: 'viewed' | 'list' | 'draft_product'
  label: string
  detail: string
  href: string
}

export const RESUME_MAX = 3
const VIEW_WINDOW_DAYS = 14
const LIST_STALE_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

export interface ResumeOptions {
  /** The Shop pages are open: Saved Lists show. */
  shop?: boolean
  /** Sellers can edit products: a draft product shows. */
  sell?: boolean
  /** The member's own pages, for the draft product row. */
  ownedListingIds?: string[]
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

async function staleList(supabase: Client, userId: string, now: Date): Promise<ResumeItem | null> {
  const { data, error } = await supabase
    .from('shopping_lists')
    .select('name, items, last_shopped_at')
    .eq('profile_id', userId)
    .order('updated_at', { ascending: false })
    .limit(10)
  if (error) return null
  const cutoff = now.getTime() - LIST_STALE_DAYS * DAY_MS
  for (const row of data ?? []) {
    const lines = Array.isArray(row.items) ? row.items.length : 0
    const shopped = row.last_shopped_at ? Date.parse(row.last_shopped_at) : 0
    if (lines === 0 || shopped > cutoff) continue
    return {
      key: 'list',
      label: `Shop Your List: ${row.name}`,
      detail: `${lines} ${lines === 1 ? 'line' : 'lines'} waiting.`,
      href: '/account/lists',
    }
  }
  return null
}

async function draftProduct(supabase: Client, listingIds: string[]): Promise<ResumeItem | null> {
  if (listingIds.length === 0) return null
  const { data, error } = await supabase
    .from('marketplace_products')
    .select('id, name')
    .in('listing_id', listingIds)
    .not('status', 'in', '(active,archived)')
    .order('updated_at', { ascending: false })
    .limit(1)
  if (error || !data?.[0]) return null
  return {
    key: 'draft_product',
    label: `Finish ${data[0].name || 'Your Product'}`,
    detail: 'Your product is still a draft. Send it to review when it is ready.',
    href: `/dashboard/products/${data[0].id}/edit`,
  }
}

export async function loadResume(supabase: Client, userId: string, opts: ResumeOptions = {}): Promise<ResumeItem[]> {
  const now = opts.now ?? new Date()
  const settled = await Promise.allSettled([
    opts.sell ? draftProduct(supabase, opts.ownedListingIds ?? []) : Promise.resolve(null),
    opts.shop ? staleList(supabase, userId, now) : Promise.resolve(null),
    lastViewed(supabase, userId, now),
  ])
  return settled
    .map((r) => (r.status === 'fulfilled' ? r.value : null))
    .filter((r): r is ResumeItem => r !== null)
    .slice(0, RESUME_MAX)
}
