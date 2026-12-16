// Shop round 2, 2e: every new shipping profile goes through here, so a page's
// first profile is its default (shipping_profiles_one_default). Called with
// the service role after the caller checked the page is the owner's.

import type { createServiceClient } from '@/lib/supabase/server'
import type { TablesInsert } from '@/lib/supabase/types'

type Service = ReturnType<typeof createServiceClient>

export async function insertShippingProfile(
  service: Service,
  listingId: string,
  profile: Omit<TablesInsert<'shipping_profiles'>, 'listing_id' | 'is_default'>
): Promise<{ id: string } | null> {
  const { count } = await service
    .from('shipping_profiles')
    .select('id', { count: 'exact', head: true })
    .eq('listing_id', listingId)
    .eq('is_default', true)
  const { data, error } = await service
    .from('shipping_profiles')
    .insert({ ...profile, listing_id: listingId, is_default: (count ?? 0) === 0 })
    .select('id')
    .single()
  if (error || !data) return null
  return { id: data.id }
}
