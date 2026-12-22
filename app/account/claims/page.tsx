import { redirect } from 'next/navigation'
import type { Metadata } from 'next'

import { createClient } from '@/lib/supabase/server'
import { getRequestUser } from '@/lib/supabase/requestUser'
import { buildEntityUrl } from '@/lib/listings/url'
import { ClaimsView, claimsShow } from '@/components/signed-in/member/ClaimsView'

export const metadata: Metadata = {
  title: 'My Claims',
}

export default async function AccountClaimsPage({
  searchParams,
}: {
  searchParams?: Promise<{ show?: string | string[] }>
}) {
  const [supabase, user] = await Promise.all([createClient(), getRequestUser()])

  if (!user) redirect('/sign-in?next=/account/claims')

  const { data: claims } = await supabase
    .from('claims')
    .select(
      'id, status, created_at, listings!claims_listing_id_fkey(id, name, slug, entity_type, cities!listings_city_id_fkey(slug), listing_details_business(city_text))'
    )
    .eq('claimant_user_id', user.id)
    .order('created_at', { ascending: false })

  const claimList = (claims ?? []) as Array<{
    id: string
    status: string
    created_at: string
    listings: {
      id: string
      name: string
      slug: string
      entity_type: string
      cities: { slug: string } | null
      listing_details_business: { city_text: string | null } | null
    } | null
  }>

  // Ticket 419: the new List template.
  const show = claimsShow((await searchParams)?.show)
  return (
    <ClaimsView
      show={show}
      claims={claimList.map((c) => ({
        id: c.id,
        status: c.status,
        createdAt: c.created_at,
        listingName: c.listings?.name ?? null,
        listingUrl: c.listings
          ? buildEntityUrl(c.listings.entity_type, c.listings.cities?.slug, c.listings.slug)
          : null,
        city: c.listings?.listing_details_business?.city_text ?? null,
      }))}
    />
  )
}
