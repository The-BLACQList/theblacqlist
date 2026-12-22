import { redirect } from 'next/navigation'
import type { Metadata } from 'next'

import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import { buildEntityUrl } from '@/lib/listings/url'
import { entityLogo } from '@/lib/listings/logo'
import { ActivityView, placeLine } from '@/components/signed-in/member/ActivityView'

export const metadata: Metadata = { title: 'Recently Viewed | Account' }

export default async function RecentlyViewedPage() {
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])

  if (!user) redirect('/sign-in?next=/account/activity')

  // Fetch the most recent page_view events for this user
  const { data: events } = await supabase
    .from('analytics_events')
    .select('entity_id, created_at')
    .eq('user_id', user.id)
    .eq('event_name', ANALYTICS_EVENTS.PAGE_VIEW)
    .eq('entity_type', 'listing')
    .order('created_at', { ascending: false })
    .limit(100)

  // Deduplicate: keep most-recent-first, max 20 unique listings
  const seenIds = new Set<string>()
  const recentIds: string[] = []
  for (const e of events ?? []) {
    if (e.entity_id && !seenIds.has(e.entity_id) && recentIds.length < 20) {
      seenIds.add(e.entity_id)
      recentIds.push(e.entity_id)
    }
  }

  type ListingRow = {
    id: string
    name: string
    slug: string
    tagline: string | null
    entity_type: string
    trust_tier: string
    logo_path: string | null
    cities: { name: string; slug: string; states: { code: string } | null } | null
    listing_details_business: { website_url: string | null } | null
  }

  let listings: ListingRow[] = []
  if (recentIds.length > 0) {
    const { data } = await supabase
      .from('listings')
      .select(
        `
        id, name, slug, tagline, entity_type, trust_tier, logo_path,
        cities!listings_city_id_fkey(name, slug, states!cities_state_id_fkey(code)),
        listing_details_business(website_url)
      `
      )
      .in('id', recentIds)
      .eq('status', 'published')
      .is('deleted_at', null)

    // Re-sort to match recency order from events
    const byId = new Map((data ?? []).map((l) => [l.id, l as unknown as ListingRow]))
    listings = recentIds.map((id) => byId.get(id)).filter((l): l is ListingRow => !!l)
  }

  // Ticket 419: the new List template.
  return (
    <ActivityView
      places={listings.map((l) => ({
        id: l.id,
        name: l.name,
        href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
        tagline: l.tagline,
        place: placeLine(l.cities),
        logo: entityLogo(l),
      }))}
    />
  )
}
