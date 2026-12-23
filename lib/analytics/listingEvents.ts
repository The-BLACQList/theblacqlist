import 'server-only'

import { createServiceClient } from '@/lib/supabase/server'

/**
 * Counts one page's own usage events (ticket 482). A number only, never a row.
 *
 * Page owners cannot read analytics_events themselves: a row says who visited
 * (account id, session, hashed IP, browser), and Privacy section 2 says owners
 * see totals. So the count runs here with the service client, which skips the
 * database's own access rules.
 *
 * The caller must already have checked that the signed-in person owns
 * `listingId`. Nothing in this file does. Chain the event name and dates on.
 */
export function countListingEvents(listingId: string) {
  return createServiceClient()
    .from('analytics_events')
    .select('id', { count: 'exact', head: true })
    .eq('entity_type', 'listing')
    .eq('entity_id', listingId)
}
